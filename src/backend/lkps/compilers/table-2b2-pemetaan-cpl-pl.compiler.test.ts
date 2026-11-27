import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { ResolvedPeriod } from '@shared/types/period.type';
import { getTestDb } from '../../../../tests/helpers/get-test-db';
import { clearEntryTables } from '../../../../tests/helpers/clear-entry-tables';
import { createTestUserRow } from '../../../../tests/helpers/create-test-user-row';
import { seedAcademicYears } from '../../db/seed/seed-academic-years';
import { seedOrganisation } from '../../db/seed/seed-organisation';
import { academicYearTable } from '../../db/tables/academic-year.table';
import { cplTable } from '../../db/tables/cpl.table';
import { cplPlTable } from '../../db/tables/cpl-pl.table';
import { kurikulumPemetaanTable } from '../../db/tables/kurikulum-pemetaan.table';
import { lkpsPeriodTable } from '../../db/tables/lkps-period.table';
import { prodiTable } from '../../db/tables/prodi.table';
import { profilLulusanTable } from '../../db/tables/profil-lulusan.table';
import { resolvePeriodYears } from '../../features/period/lib/resolve-period-years';
import { compileTable2b2PemetaanCplPl } from './table-2b2-pemetaan-cpl-pl.compiler';

const db = getTestDb();
const USER_ID = 'cplpl-compiler-cmp';
let prodiId: string;
let period: ResolvedPeriod;

async function clearScoped(): Promise<void> {
  await db.delete(cplPlTable);
  await db.delete(cplTable);
  await db.delete(profilLulusanTable);
  await db.delete(kurikulumPemetaanTable);
}

beforeAll(async () => {
  await seedOrganisation(db);
  await seedAcademicYears(db);
  const [prodi] = await db.select({ id: prodiTable.id }).from(prodiTable).limit(1);
  prodiId = prodi!.id;
  await createTestUserRow({ id: USER_ID, email: `${USER_ID}@test.local`, name: 'CPL-PL Compiler' });

  // Not the earliest year: `resolvePeriodYears` needs TS-1, TS-2 and TS-3 behind the anchor.
  const [tsYear] = await db.select().from(academicYearTable).where(eq(academicYearTable.startYear, 2025)).limit(1);
  await clearEntryTables();
  const [row] = await db.insert(lkpsPeriodTable).values({ prodiId, tsYearId: tsYear!.id, status: 'open', createdBy: USER_ID }).returning();
  period = await resolvePeriodYears(db, row!);
});

beforeEach(clearScoped);

afterAll(async () => {
  await clearScoped();
  await clearEntryTables();
});

describe('compileTable2b2PemetaanCplPl', () => {
  it('still shows the full CPL/PL structure before the shared record is even submitted, but every checkmark is blank', async () => {
    const [cpl] = await db.insert(cplTable).values({ prodiId, kode: 'CPL1', deskripsi: 'Pertama', sort: 0 }).returning({ id: cplTable.id });
    await db.insert(profilLulusanTable).values({ prodiId, kode: 'PL1', deskripsi: 'Pertama', sort: 0 });
    await db.insert(cplPlTable).values({ cplId: cpl!.id, profilLulusanId: (await db.select().from(profilLulusanTable))[0]!.id });
    const [kp] = await db.insert(kurikulumPemetaanTable).values({ prodiId, periodId: period.id, status: 'draft' }).returning();

    const model = await compileTable2b2PemetaanCplPl(db, { prodiId, period, mode: 'preview' });

    expect(model.code).toBe('2.B.2');
    expect(model.rows).toHaveLength(1);
    expect(model.rows[0]).toMatchObject({ entry: { status: 'draft', id: kp!.id }, cells: [{ v: 'CPL1' }, { v: null, kind: 'check' }] });
  });

  it('builds the full grid with dynamic PL columns, dashes where nothing is mapped (empty mapping)', async () => {
    // Sort order is deliberately the reverse of Kode order, to prove rows/columns are ordered by
    // Kode and not by the master-data `sort` column.
    await db.insert(cplTable).values([
      { prodiId, kode: 'CPL1', deskripsi: 'Pertama', sort: 1 },
      { prodiId, kode: 'CPL2', deskripsi: 'Kedua', sort: 0 },
    ]);
    await db.insert(profilLulusanTable).values([
      { prodiId, kode: 'PL2', deskripsi: 'Kedua', sort: 1 },
      { prodiId, kode: 'PL1', deskripsi: 'Pertama', sort: 0 },
    ]);
    await db.insert(kurikulumPemetaanTable).values({ prodiId, periodId: period.id, status: 'verified' });

    const model = await compileTable2b2PemetaanCplPl(db, { prodiId, period, mode: 'export' });

    expect(model.header).toEqual([[{ label: 'CPL' }, { label: 'PL1' }, { label: 'PL2' }]]);
    expect(model.columnCount).toBe(3);
    expect(model.rows.map((row) => row.cells[0]!.v)).toEqual(['CPL1', 'CPL2']);
    expect(model.rows.every((row) => row.cells.slice(1).every((cell) => cell.v === null && cell.kind === 'check'))).toBe(true);
  });

  it('marks a mapped pair with a check, by Kode order', async () => {
    const [cpl1] = await db.insert(cplTable).values({ prodiId, kode: 'CPL1', deskripsi: 'Pertama', sort: 0 }).returning({ id: cplTable.id });
    const [pl1] = await db.insert(profilLulusanTable).values({ prodiId, kode: 'PL1', deskripsi: 'Pertama', sort: 0 }).returning({ id: profilLulusanTable.id });
    await db.insert(profilLulusanTable).values({ prodiId, kode: 'PL2', deskripsi: 'Kedua', sort: 1 });
    await db.insert(cplPlTable).values({ cplId: cpl1!.id, profilLulusanId: pl1!.id });
    const [kp] = await db.insert(kurikulumPemetaanTable).values({ prodiId, periodId: period.id, status: 'verified' }).returning();

    const model = await compileTable2b2PemetaanCplPl(db, { prodiId, period, mode: 'export' });

    expect(model.rows[0]).toEqual({
      variant: 'data',
      entry: { entityType: 'kurikulum_pemetaan', id: kp!.id, status: 'verified' },
      cells: [{ v: 'CPL1', kind: 'text', align: 'left' }, { v: true, kind: 'check' }, { v: null, kind: 'check' }],
    });
  });

  it('excludes archived CPL and PL from the grid', async () => {
    await db.insert(cplTable).values({ prodiId, kode: 'CPL1', deskripsi: 'Arsip', sort: 0, archivedAt: new Date() });
    await db.insert(profilLulusanTable).values({ prodiId, kode: 'PL1', deskripsi: 'Arsip', sort: 0, archivedAt: new Date() });
    await db.insert(kurikulumPemetaanTable).values({ prodiId, periodId: period.id, status: 'verified' });

    const model = await compileTable2b2PemetaanCplPl(db, { prodiId, period, mode: 'export' });

    expect(model.rows).toEqual([]);
    expect(model.header).toEqual([[{ label: 'CPL' }]]);
  });

  it('blanks the checkmark in export mode for a merely-submitted record, but shows it in preview mode', async () => {
    const [cpl] = await db.insert(cplTable).values({ prodiId, kode: 'CPL1', deskripsi: 'Pertama', sort: 0 }).returning({ id: cplTable.id });
    const [pl] = await db.insert(profilLulusanTable).values({ prodiId, kode: 'PL1', deskripsi: 'Pertama', sort: 0 }).returning({ id: profilLulusanTable.id });
    await db.insert(cplPlTable).values({ cplId: cpl!.id, profilLulusanId: pl!.id });
    await db.insert(kurikulumPemetaanTable).values({ prodiId, periodId: period.id, status: 'submitted' });

    const exported = await compileTable2b2PemetaanCplPl(db, { prodiId, period, mode: 'export' });
    expect(exported.rows).toHaveLength(1);
    expect(exported.rows[0]!.cells[1]).toEqual({ v: null, kind: 'check' });

    const previewed = await compileTable2b2PemetaanCplPl(db, { prodiId, period, mode: 'preview' });
    expect(previewed.rows[0]!.cells[1]).toEqual({ v: true, kind: 'check' });
    expect(previewed.rows[0]!.entry).toMatchObject({ status: 'submitted' });
  });

  it('shows the structure with no entry marking when no kurikulum_pemetaan row exists at all yet', async () => {
    await db.insert(cplTable).values({ prodiId, kode: 'CPL1', deskripsi: 'Pertama', sort: 0 });
    await db.insert(profilLulusanTable).values({ prodiId, kode: 'PL1', deskripsi: 'Pertama', sort: 0 });

    const model = await compileTable2b2PemetaanCplPl(db, { prodiId, period, mode: 'preview' });

    expect(model.rows).toHaveLength(1);
    expect(model.rows[0]!.entry).toBeUndefined();
    expect(model.rows[0]!.cells[1]).toEqual({ v: null, kind: 'check' });
  });
});
