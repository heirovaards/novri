import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { ResolvedPeriod } from '@shared/types/period.type';
import { getTestDb } from '../../../../tests/helpers/get-test-db';
import { clearEntryTables } from '../../../../tests/helpers/clear-entry-tables';
import { createTestUserRow } from '../../../../tests/helpers/create-test-user-row';
import { seedAcademicYears } from '../../db/seed/seed-academic-years';
import { seedOrganisation } from '../../db/seed/seed-organisation';
import { academicYearTable } from '../../db/tables/academic-year.table';
import { lkpsPeriodTable } from '../../db/tables/lkps-period.table';
import { prodiTable } from '../../db/tables/prodi.table';
import { visiMisiTable } from '../../db/tables/visi-misi.table';
import { resolvePeriodYears } from '../../features/period/lib/resolve-period-years';
import { compileTable6VisiMisi } from './table-6-visi-misi.compiler';

const db = getTestDb();
const USER_ID = 'visi-misi-compiler-cmp';
let prodiId: string;
let period: ResolvedPeriod;
let periodId: string;

beforeAll(async () => {
  await seedOrganisation(db);
  await seedAcademicYears(db);
  const [prodi] = await db.select({ id: prodiTable.id }).from(prodiTable).limit(1);
  prodiId = prodi!.id;
  await createTestUserRow({ id: USER_ID, email: `${USER_ID}@test.local`, name: 'Visi Misi Compiler' });

  const [tsYear] = await db.select().from(academicYearTable).where(eq(academicYearTable.startYear, 2025)).limit(1);
  await clearEntryTables();
  const [row] = await db.insert(lkpsPeriodTable).values({ prodiId, tsYearId: tsYear!.id, status: 'open', createdBy: USER_ID }).returning();
  period = await resolvePeriodYears(db, row!);
  periodId = row!.id;
});

beforeEach(async () => {
  await db.delete(visiMisiTable);
});

afterAll(clearEntryTables);

describe('compileTable6VisiMisi', () => {
  it('builds the two header rows and two value rows, with multi-line text preserved', async () => {
    const [row] = await db
      .insert(visiMisiTable)
      .values({
        prodiId,
        periodId,
        visiPt: 'Baris 1\nBaris 2',
        visiUpps: 'Visi UPPS',
        visiKeilmuanPs: 'Visi Keilmuan PS',
        misiPt: 'Misi PT',
        misiUpps: 'Misi UPPS',
        status: 'verified',
      })
      .returning({ id: visiMisiTable.id });

    const model = await compileTable6VisiMisi(db, { prodiId, period, mode: 'export' });

    expect(model.code).toBe('6');
    expect(model.title).toBe('Tabel 6 Kesesuaian Visi, Misi');
    expect(model.header).toEqual([]);
    expect(model.footer).toEqual([]);
    expect(model.columnCount).toBe(3);
    expect(model.rows).toEqual([
      { variant: 'subheader', cells: [{ v: 'Visi PT', kind: 'text', align: 'left' }, { v: 'Visi UPPS', kind: 'text', align: 'left' }, { v: 'Visi Keilmuan PS', kind: 'text', align: 'left' }] },
      {
        variant: 'data',
        entry: { entityType: 'visi_misi', id: row!.id, status: 'verified' },
        cells: [
          { v: 'Baris 1\nBaris 2', kind: 'text', align: 'left' },
          { v: 'Visi UPPS', kind: 'text', align: 'left' },
          { v: 'Visi Keilmuan PS', kind: 'text', align: 'left' },
        ],
      },
      { variant: 'subheader', cells: [{ v: 'Misi PT', kind: 'text', align: 'left' }, { v: 'Misi UPPS', kind: 'text', align: 'left' }, { v: null, kind: 'text', align: 'left' }] },
      {
        variant: 'data',
        entry: { entityType: 'visi_misi', id: row!.id, status: 'verified' },
        cells: [{ v: 'Misi PT', kind: 'text', align: 'left' }, { v: 'Misi UPPS', kind: 'text', align: 'left' }, { v: null, kind: 'text', align: 'left' }],
      },
    ]);
  });

  it('still prints the fixed layout with "—"-rendering blanks when no row qualifies', async () => {
    const model = await compileTable6VisiMisi(db, { prodiId, period, mode: 'export' });

    expect(model.rows).toHaveLength(4);
    expect(model.rows[1]!.entry).toBeUndefined();
    expect(model.rows[1]!.cells[0]).toEqual({ v: null, kind: 'text', align: 'left' });
  });

  it('excludes a submitted row in export mode and includes it in preview mode', async () => {
    const [submitted] = await db.insert(visiMisiTable).values({ prodiId, periodId, visiPt: 'Draf lanjut', status: 'submitted' }).returning({ id: visiMisiTable.id });

    const exported = await compileTable6VisiMisi(db, { prodiId, period, mode: 'export' });
    expect(exported.rows[1]!.entry).toBeUndefined();

    const previewed = await compileTable6VisiMisi(db, { prodiId, period, mode: 'preview' });
    expect(previewed.rows[1]!.entry).toEqual({ entityType: 'visi_misi', id: submitted!.id, status: 'submitted' });
  });

  it('never shows a draft row in either mode', async () => {
    await db.insert(visiMisiTable).values({ prodiId, periodId, visiPt: 'Draf', status: 'draft' });

    const previewed = await compileTable6VisiMisi(db, { prodiId, period, mode: 'preview' });
    expect(previewed.rows[1]!.entry).toBeUndefined();
  });
});
