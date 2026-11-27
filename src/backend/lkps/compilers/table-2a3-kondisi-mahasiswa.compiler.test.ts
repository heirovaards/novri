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
import { mhsDataTable } from '../../db/tables/mhs-data.table';
import { mhsKondisiTable } from '../../db/tables/mhs-kondisi.table';
import { prodiTable } from '../../db/tables/prodi.table';
import { resolvePeriodYears } from '../../features/period/lib/resolve-period-years';
import { compileTable2a3KondisiMahasiswa } from './table-2a3-kondisi-mahasiswa.compiler';

const db = getTestDb();
const USER_ID = 'kondisi-compiler-cmp';
let prodiId: string;
let period: ResolvedPeriod;

beforeAll(async () => {
  await seedOrganisation(db);
  await seedAcademicYears(db);
  const [prodi] = await db.select({ id: prodiTable.id }).from(prodiTable).limit(1);
  prodiId = prodi!.id;
  await createTestUserRow({ id: USER_ID, email: `${USER_ID}@test.local`, name: 'Kondisi Compiler' });

  // Not the earliest year: `resolvePeriodYears` needs TS-1, TS-2 and TS-3 behind the anchor.
  const [tsYear] = await db.select().from(academicYearTable).where(eq(academicYearTable.startYear, 2025)).limit(1);
  await clearEntryTables();
  const [row] = await db.insert(lkpsPeriodTable).values({ prodiId, tsYearId: tsYear!.id, status: 'open', createdBy: USER_ID }).returning();
  period = await resolvePeriodYears(db, row!);
});

beforeEach(async () => {
  await db.delete(mhsKondisiTable);
  await db.delete(mhsDataTable);
});

afterAll(clearEntryTables);

describe('compileTable2a3KondisiMahasiswa', () => {
  it('lays out the header, title and the four fixed measure rows, TS first blank', async () => {
    const model = await compileTable2a3KondisiMahasiswa(db, { prodiId, period, mode: 'export' });

    expect(model.code).toBe('2.A.3');
    expect(model.title).toBe('Tabel 2.A.3 Kondisi Jumlah Mahasiswa');
    expect(model.header).toEqual([[{ label: '' }, { label: 'TS-2' }, { label: 'TS-1' }, { label: 'TS' }, { label: 'Jumlah' }]]);
    expect(model.columnCount).toBe(5);
    expect(model.rows.map((row) => row.cells[0]!.v)).toEqual(['Mahasiswa Baru', 'Mahasiswa Aktif pada saat TS', 'Lulus pada saat TS', 'Mengundurkan Diri/DO pada saat TS']);
    expect(model.footer).toEqual([]);
    expect(model.rows.every((row) => row.entry === undefined)).toBe(true);
  });

  it('prints each cohort’s Aktif/Lulus/DO from its own row and sums them into Jumlah', async () => {
    await db.insert(mhsKondisiTable).values([
      { prodiId, periodId: period.id, cohortYearId: period.ts2.id, aktifTs: 10, lulusTs: 1, doTs: 0, status: 'verified', createdBy: USER_ID, updatedBy: USER_ID },
      { prodiId, periodId: period.id, cohortYearId: period.ts1.id, aktifTs: 20, lulusTs: 0, doTs: 1, status: 'verified', createdBy: USER_ID, updatedBy: USER_ID },
      { prodiId, periodId: period.id, cohortYearId: period.ts.id, aktifTs: 40, lulusTs: 0, doTs: 2, status: 'verified', createdBy: USER_ID, updatedBy: USER_ID },
    ]);

    const model = await compileTable2a3KondisiMahasiswa(db, { prodiId, period, mode: 'export' });

    expect(model.rows[1]).toEqual({
      variant: 'data',
      cells: [{ v: 'Mahasiswa Aktif pada saat TS', kind: 'text', align: 'left' }, { v: 10, kind: 'int', align: 'right' }, { v: 20, kind: 'int', align: 'right' }, { v: 40, kind: 'int', align: 'right' }, { v: 70, kind: 'int', align: 'right' }],
    });
    expect(model.rows[2]!.cells.at(-1)).toEqual({ v: 1, kind: 'int', align: 'right' });
    expect(model.rows[3]!.cells.at(-1)).toEqual({ v: 3, kind: 'int', align: 'right' });
  });

  it('reads Mahasiswa Baru from 2.A.1’s verified total, not from mhs_kondisi', async () => {
    await db.insert(mhsDataTable).values({
      prodiId,
      academicYearId: period.ts1.id,
      status: 'verified',
      baruRegDiterima: 25,
      baruRegAfirmasi: 2,
      baruRegKk: 1,
      baruRplDiterima: 0,
      baruRplAfirmasi: 0,
      baruRplKk: 0,
      createdBy: USER_ID,
      updatedBy: USER_ID,
    });

    const model = await compileTable2a3KondisiMahasiswa(db, { prodiId, period, mode: 'export' });

    expect(model.rows[0]!.cells).toEqual([
      { v: 'Mahasiswa Baru', kind: 'text', align: 'left' },
      { v: null, kind: 'int', align: 'right' },
      { v: 28, kind: 'int', align: 'right' },
      { v: null, kind: 'int', align: 'right' },
      { v: 28, kind: 'int', align: 'right' },
    ]);
  });

  it('prints "—" for a cohort with no live row, and Jumlah sums only what is present', async () => {
    await db.insert(mhsKondisiTable).values({ prodiId, periodId: period.id, cohortYearId: period.ts.id, aktifTs: 5, lulusTs: null, doTs: null, status: 'verified', createdBy: USER_ID, updatedBy: USER_ID });

    const model = await compileTable2a3KondisiMahasiswa(db, { prodiId, period, mode: 'export' });

    expect(model.rows[1]!.cells).toEqual([
      { v: 'Mahasiswa Aktif pada saat TS', kind: 'text', align: 'left' },
      { v: null, kind: 'int', align: 'right' },
      { v: null, kind: 'int', align: 'right' },
      { v: 5, kind: 'int', align: 'right' },
      { v: 5, kind: 'int', align: 'right' },
    ]);
    // Entirely absent across all three cohorts: Jumlah is null, not 0.
    expect(model.rows[2]!.cells).toEqual([
      { v: 'Lulus pada saat TS', kind: 'text', align: 'left' },
      { v: null, kind: 'int', align: 'right' },
      { v: null, kind: 'int', align: 'right' },
      { v: null, kind: 'int', align: 'right' },
      { v: null, kind: 'int', align: 'right' },
    ]);
  });

  it('excludes a submitted cohort in export mode and includes it in preview mode', async () => {
    await db.insert(mhsKondisiTable).values({ prodiId, periodId: period.id, cohortYearId: period.ts.id, aktifTs: 8, status: 'submitted', createdBy: USER_ID, updatedBy: USER_ID });

    const exported = await compileTable2a3KondisiMahasiswa(db, { prodiId, period, mode: 'export' });
    expect(exported.rows[1]!.cells[3]).toEqual({ v: null, kind: 'int', align: 'right' });

    const previewed = await compileTable2a3KondisiMahasiswa(db, { prodiId, period, mode: 'preview' });
    expect(previewed.rows[1]!.cells[3]).toEqual({ v: 8, kind: 'int', align: 'right' });
  });

  it('never shows a draft cohort in either mode', async () => {
    await db.insert(mhsKondisiTable).values({ prodiId, periodId: period.id, cohortYearId: period.ts.id, aktifTs: 8, status: 'draft', createdBy: USER_ID, updatedBy: USER_ID });

    const model = await compileTable2a3KondisiMahasiswa(db, { prodiId, period, mode: 'preview' });
    expect(model.rows[1]!.cells[3]).toEqual({ v: null, kind: 'int', align: 'right' });
  });
});
