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
import { cpmkTable } from '../../db/tables/cpmk.table';
import { cpmkMkTable } from '../../db/tables/cpmk-mk.table';
import { kurikulumPemetaanTable } from '../../db/tables/kurikulum-pemetaan.table';
import { lkpsPeriodTable } from '../../db/tables/lkps-period.table';
import { mataKuliahTable } from '../../db/tables/mata-kuliah.table';
import { prodiTable } from '../../db/tables/prodi.table';
import { resolvePeriodYears } from '../../features/period/lib/resolve-period-years';
import { compileTable2b3PetaPemenuhanCpl } from './table-2b3-peta-pemenuhan-cpl.compiler';

const db = getTestDb();
const USER_ID = 'peta-cpl-compiler-cmp';
let prodiId: string;
let period: ResolvedPeriod;

async function clearScoped(): Promise<void> {
  await db.delete(cpmkMkTable);
  await db.delete(cpmkTable);
  await db.delete(mataKuliahTable);
  await db.delete(cplTable);
  await db.delete(kurikulumPemetaanTable).where(eq(kurikulumPemetaanTable.periodId, period.id));
}

beforeAll(async () => {
  await seedOrganisation(db);
  await seedAcademicYears(db);
  const [prodi] = await db.select({ id: prodiTable.id }).from(prodiTable).limit(1);
  prodiId = prodi!.id;
  await createTestUserRow({ id: USER_ID, email: `${USER_ID}@test.local`, name: 'Peta CPL Compiler' });

  // Not the earliest year: `resolvePeriodYears` needs TS-1, TS-2 and TS-3 behind the anchor.
  const [tsYear] = await db.select().from(academicYearTable).where(eq(academicYearTable.startYear, 2025)).limit(1);
  await clearEntryTables();
  const [row] = await db.insert(lkpsPeriodTable).values({ prodiId, tsYearId: tsYear!.id, status: 'open', createdBy: USER_ID }).returning();
  period = await resolvePeriodYears(db, row!);
});

beforeEach(async () => {
  await clearScoped();
});

afterAll(async () => {
  await clearScoped();
  await clearEntryTables();
});

async function seedOneCplOneCpmk(): Promise<{ cplId: string; cpmkId: string }> {
  const [cpl] = await db.insert(cplTable).values({ prodiId, kode: 'CPL-1', deskripsi: 'CPL Satu', sort: 0 }).returning({ id: cplTable.id });
  const [cpmk] = await db.insert(cpmkTable).values({ cplId: cpl!.id, kode: 'CPMK-1', deskripsi: 'CPMK Satu', sort: 0 }).returning({ id: cpmkTable.id });
  return { cplId: cpl!.id, cpmkId: cpmk!.id };
}

describe('compileTable2b3PetaPemenuhanCpl', () => {
  it('reports the table code, title and a default 8-semester header with no master data', async () => {
    const model = await compileTable2b3PetaPemenuhanCpl(db, { prodiId, period, mode: 'export' });

    expect(model.code).toBe('2.B.3');
    expect(model.title).toBe('Tabel 2.B.3 Peta Pemenuhan CPL');
    expect(model.columnCount).toBe(10);
    expect(model.header).toEqual([
      [{ label: 'CPL' }, { label: 'CPMK' }, ...Array.from({ length: 8 }, (_, index) => ({ label: `Semester ${index + 1}` }))],
    ]);
    expect(model.rows).toEqual([]);
  });

  it('merges the CPL cell with rowSpan over its CPMK rows and blanks mapping content before submission', async () => {
    const { cplId, cpmkId } = await seedOneCplOneCpmk();
    const [cpmk2] = await db.insert(cpmkTable).values({ cplId, kode: 'CPMK-2', deskripsi: 'CPMK Dua', sort: 1 }).returning({ id: cpmkTable.id });
    const [mk] = await db.insert(mataKuliahTable).values({ prodiId, kode: 'MK01', nama: 'MK', sks: 3, semester: 1 }).returning({ id: mataKuliahTable.id });
    await db.insert(cpmkMkTable).values({ cpmkId, mataKuliahId: mk!.id });
    await db.insert(kurikulumPemetaanTable).values({ periodId: period.id, prodiId, status: 'draft' });

    const model = await compileTable2b3PetaPemenuhanCpl(db, { prodiId, period, mode: 'preview' });

    expect(model.rows).toHaveLength(2);
    expect(model.rows[0]!.cells[0]).toEqual({ v: 'CPL-1', kind: 'text', align: 'left', rowSpan: 2 });
    expect(model.rows[0]!.cells[1]).toEqual({ v: 'CPMK-1', kind: 'text', align: 'left' });
    expect(model.rows[0]!.cells[2]).toEqual({ v: null, kind: 'text', align: 'left' }); // Semester 1, blanked: not yet submitted.
    expect(model.rows[1]!.cells).toHaveLength(9); // CPMK + 8 semesters; the CPL cell is omitted entirely on the second row.
    expect(model.rows[1]!.cells[0]).toEqual({ v: 'CPMK-2', kind: 'text', align: 'left' });
    expect(cpmk2).toBeDefined();
  });

  it('shows the comma-joined course Kode once the shared record is submitted (preview) or verified (export)', async () => {
    const { cpmkId } = await seedOneCplOneCpmk();
    const [mk1] = await db.insert(mataKuliahTable).values({ prodiId, kode: 'MK02', nama: 'MK Dua', sks: 3, semester: 2 }).returning({ id: mataKuliahTable.id });
    const [mk2] = await db.insert(mataKuliahTable).values({ prodiId, kode: 'MK01', nama: 'MK Satu', sks: 3, semester: 2 }).returning({ id: mataKuliahTable.id });
    await db.insert(cpmkMkTable).values([
      { cpmkId, mataKuliahId: mk1!.id },
      { cpmkId, mataKuliahId: mk2!.id },
    ]);
    await db.insert(kurikulumPemetaanTable).values({ periodId: period.id, prodiId, status: 'submitted' });

    const preview = await compileTable2b3PetaPemenuhanCpl(db, { prodiId, period, mode: 'preview' });
    expect(preview.rows[0]!.cells[3]).toEqual({ v: 'MK01, MK02', kind: 'text', align: 'left' }); // Semester 2, sorted by Kode.

    const exported = await compileTable2b3PetaPemenuhanCpl(db, { prodiId, period, mode: 'export' });
    expect(exported.rows[0]!.cells[3]).toEqual({ v: null, kind: 'text', align: 'left' }); // Submitted, not verified: blanked in export.
  });

  it('widens past 8 semesters when an active Mata Kuliah reaches a later one', async () => {
    await db.insert(mataKuliahTable).values({ prodiId, kode: 'MK09', nama: 'MK Sembilan', sks: 3, semester: 9 });

    const model = await compileTable2b3PetaPemenuhanCpl(db, { prodiId, period, mode: 'export' });

    expect(model.columnCount).toBe(11); // CPL + CPMK + 9 semesters.
    expect(model.header[0]).toHaveLength(11);
  });

  it('excludes archived CPL, CPMK and Mata Kuliah', async () => {
    const [cpl] = await db.insert(cplTable).values({ prodiId, kode: 'CPL-ARC', deskripsi: 'CPL Arsip', sort: 0, archivedAt: new Date() }).returning({ id: cplTable.id });
    await db.insert(cpmkTable).values({ cplId: cpl!.id, kode: 'CPMK-ARC-PARENT', deskripsi: 'CPMK', sort: 0 });
    const { cplId, cpmkId } = await seedOneCplOneCpmk();
    const [archivedCpmk] = await db.insert(cpmkTable).values({ cplId, kode: 'CPMK-ARC', deskripsi: 'Arsip', sort: 1, archivedAt: new Date() }).returning({ id: cpmkTable.id });
    const [mk] = await db.insert(mataKuliahTable).values({ prodiId, kode: 'MK01', nama: 'MK', sks: 3, semester: 1, archivedAt: new Date() }).returning({ id: mataKuliahTable.id });
    await db.insert(cpmkMkTable).values({ cpmkId, mataKuliahId: mk!.id });
    await db.insert(kurikulumPemetaanTable).values({ periodId: period.id, prodiId, status: 'verified' });

    const model = await compileTable2b3PetaPemenuhanCpl(db, { prodiId, period, mode: 'export' });

    // One active CPL (CPL-1 from the archived block never appears), one active CPMK (archivedCpmk excluded).
    expect(model.rows).toHaveLength(1);
    expect(model.rows[0]!.cells[1]).toEqual({ v: 'CPMK-1', kind: 'text', align: 'left' });
    expect(model.rows[0]!.cells[2]).toEqual({ v: null, kind: 'text', align: 'left' }); // The mapped course was archived too.
    expect(archivedCpmk).toBeDefined();
  });

  it('attaches the shared record as the row entry, demoted when not verified', async () => {
    const { cpmkId } = await seedOneCplOneCpmk();
    const [kp] = await db.insert(kurikulumPemetaanTable).values({ periodId: period.id, prodiId, status: 'submitted' }).returning({ id: kurikulumPemetaanTable.id });

    const model = await compileTable2b3PetaPemenuhanCpl(db, { prodiId, period, mode: 'preview' });

    expect(model.rows[0]!.entry).toEqual({ entityType: 'kurikulum_pemetaan', id: kp!.id, status: 'submitted' });
    expect(cpmkId).toBeDefined();
  });

  it('carries no entry when no kurikulum_pemetaan row exists yet', async () => {
    await seedOneCplOneCpmk();

    const model = await compileTable2b3PetaPemenuhanCpl(db, { prodiId, period, mode: 'preview' });

    expect(model.rows[0]!.entry).toBeUndefined();
  });
});
