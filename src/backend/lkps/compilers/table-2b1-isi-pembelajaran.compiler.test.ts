import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { ResolvedPeriod } from '@shared/types/period.type';
import { getTestDb } from '../../../../tests/helpers/get-test-db';
import { clearEntryTables } from '../../../../tests/helpers/clear-entry-tables';
import { createTestUserRow } from '../../../../tests/helpers/create-test-user-row';
import { seedAcademicYears } from '../../db/seed/seed-academic-years';
import { seedOrganisation } from '../../db/seed/seed-organisation';
import { academicYearTable } from '../../db/tables/academic-year.table';
import { kurikulumPemetaanTable } from '../../db/tables/kurikulum-pemetaan.table';
import { lkpsPeriodTable } from '../../db/tables/lkps-period.table';
import { mataKuliahTable } from '../../db/tables/mata-kuliah.table';
import { mkPlTable } from '../../db/tables/mk-pl.table';
import { profilLulusanTable } from '../../db/tables/profil-lulusan.table';
import { prodiTable } from '../../db/tables/prodi.table';
import { resolvePeriodYears } from '../../features/period/lib/resolve-period-years';
import { compileTable2b1IsiPembelajaran } from './table-2b1-isi-pembelajaran.compiler';

const db = getTestDb();
const USER_ID = 'isi-pembelajaran-compiler';
let prodiId: string;
let period: ResolvedPeriod;

async function clearScoped(): Promise<void> {
  await db.delete(mkPlTable);
  await db.delete(mataKuliahTable);
  await db.delete(profilLulusanTable);
  await clearEntryTables();
}

beforeAll(async () => {
  await seedOrganisation(db);
  await seedAcademicYears(db);
  const [prodi] = await db.select({ id: prodiTable.id }).from(prodiTable).limit(1);
  prodiId = prodi!.id;
  await createTestUserRow({ id: USER_ID, email: `${USER_ID}@test.local`, name: 'Isi Pembelajaran Compiler' });

  const [tsYear] = await db.select().from(academicYearTable).where(eq(academicYearTable.startYear, 2025)).limit(1);
  await clearScoped();
  const [row] = await db.insert(lkpsPeriodTable).values({ prodiId, tsYearId: tsYear!.id, status: 'open', createdBy: USER_ID }).returning();
  period = await resolvePeriodYears(db, row!);
});

beforeEach(async () => {
  await db.delete(mkPlTable);
  await db.delete(mataKuliahTable);
  await db.delete(profilLulusanTable);
  await db.delete(kurikulumPemetaanTable);
});

afterAll(clearScoped);

async function insertKurikulum(status: 'draft' | 'submitted' | 'verified'): Promise<void> {
  await db.insert(kurikulumPemetaanTable).values({ prodiId, periodId: period.id, status });
}

describe('compileTable2b1IsiPembelajaran', () => {
  it('lays out a two-row header with dynamic PL columns, ordering rows by semester then kode', async () => {
    await db.insert(mataKuliahTable).values({ prodiId, kode: 'MK02', nama: 'Mata Kuliah Dua', sks: 2, semester: 2 });
    await db.insert(mataKuliahTable).values({ prodiId, kode: 'MK01', nama: 'Mata Kuliah Satu', sks: 3, semester: 1 });
    await db.insert(profilLulusanTable).values([
      { prodiId, kode: 'PL1', deskripsi: 'Profil 1', sort: 1 },
      { prodiId, kode: 'PL2', deskripsi: 'Profil 2', sort: 2 },
    ]);

    const model = await compileTable2b1IsiPembelajaran(db, { prodiId, period, mode: 'export' });

    expect(model.code).toBe('2.B.1');
    expect(model.title).toBe('Tabel 2.B.1 Isi Pembelajaran');
    expect(model.header).toEqual([
      [{ label: 'No.', rowSpan: 2 }, { label: 'Mata Kuliah', rowSpan: 2 }, { label: 'SKS', rowSpan: 2 }, { label: 'Semester', rowSpan: 2 }, { label: 'Profil Lulusan (PL)', colSpan: 2 }],
      [{ label: 'PL1' }, { label: 'PL2' }],
    ]);
    expect(model.columnCount).toBe(6);
    expect(model.rows.map((row) => row.cells[1]!.v)).toEqual(['Mata Kuliah Satu', 'Mata Kuliah Dua']);
    expect(model.rows.every((row) => row.entry === undefined)).toBe(true);
    expect(model.footer).toEqual([]);
  });

  it('collapses to a single-row header when there is no active Profil Lulusan', async () => {
    await db.insert(mataKuliahTable).values({ prodiId, kode: 'MK01', nama: 'Mata Kuliah Satu', sks: 3, semester: 1 });

    const model = await compileTable2b1IsiPembelajaran(db, { prodiId, period, mode: 'export' });

    expect(model.header).toEqual([[{ label: 'No.' }, { label: 'Mata Kuliah' }, { label: 'SKS' }, { label: 'Semester' }]]);
    expect(model.columnCount).toBe(4);
  });

  it('excludes archived Mata Kuliah and Profil Lulusan', async () => {
    await db.insert(mataKuliahTable).values({ prodiId, kode: 'MK01', nama: 'Mata Kuliah Aktif', sks: 3, semester: 1 });
    await db.insert(mataKuliahTable).values({ prodiId, kode: 'MK99', nama: 'Mata Kuliah Arsip', sks: 3, semester: 1, archivedAt: new Date() });
    await db.insert(profilLulusanTable).values({ prodiId, kode: 'PL1', deskripsi: 'Profil 1', sort: 1 });
    await db.insert(profilLulusanTable).values({ prodiId, kode: 'PL9', deskripsi: 'Arsip', sort: 2, archivedAt: new Date() });

    const model = await compileTable2b1IsiPembelajaran(db, { prodiId, period, mode: 'export' });

    expect(model.rows).toHaveLength(1);
    expect(model.columnCount).toBe(5);
  });

  it('shows "√" for a mapped cell in export mode only once the shared record is verified', async () => {
    const [mk] = await db.insert(mataKuliahTable).values({ prodiId, kode: 'MK01', nama: 'Mata Kuliah Satu', sks: 3, semester: 1 }).returning({ id: mataKuliahTable.id });
    const [pl] = await db.insert(profilLulusanTable).values({ prodiId, kode: 'PL1', deskripsi: 'Profil 1', sort: 1 }).returning({ id: profilLulusanTable.id });
    await db.insert(mkPlTable).values({ mataKuliahId: mk!.id, profilLulusanId: pl!.id });
    await insertKurikulum('submitted');

    const draft = await compileTable2b1IsiPembelajaran(db, { prodiId, period, mode: 'export' });
    expect(draft.rows[0]!.cells[4]).toMatchObject({ v: null });

    await db.update(kurikulumPemetaanTable).set({ status: 'verified' }).where(eq(kurikulumPemetaanTable.periodId, period.id));
    const verified = await compileTable2b1IsiPembelajaran(db, { prodiId, period, mode: 'export' });
    expect(verified.rows[0]!.cells[4]).toMatchObject({ v: '√' });
  });

  it('shows "√" in preview mode once submitted, without needing verification', async () => {
    const [mk] = await db.insert(mataKuliahTable).values({ prodiId, kode: 'MK01', nama: 'Mata Kuliah Satu', sks: 3, semester: 1 }).returning({ id: mataKuliahTable.id });
    const [pl] = await db.insert(profilLulusanTable).values({ prodiId, kode: 'PL1', deskripsi: 'Profil 1', sort: 1 }).returning({ id: profilLulusanTable.id });
    await db.insert(mkPlTable).values({ mataKuliahId: mk!.id, profilLulusanId: pl!.id });
    await insertKurikulum('submitted');

    const model = await compileTable2b1IsiPembelajaran(db, { prodiId, period, mode: 'preview' });

    expect(model.rows[0]!.cells[4]).toMatchObject({ v: '√' });
  });

  it('shows no mapping at all when no kurikulum_pemetaan record exists yet', async () => {
    const [mk] = await db.insert(mataKuliahTable).values({ prodiId, kode: 'MK01', nama: 'Mata Kuliah Satu', sks: 3, semester: 1 }).returning({ id: mataKuliahTable.id });
    const [pl] = await db.insert(profilLulusanTable).values({ prodiId, kode: 'PL1', deskripsi: 'Profil 1', sort: 1 }).returning({ id: profilLulusanTable.id });
    await db.insert(mkPlTable).values({ mataKuliahId: mk!.id, profilLulusanId: pl!.id });

    const model = await compileTable2b1IsiPembelajaran(db, { prodiId, period, mode: 'preview' });

    expect(model.rows[0]!.cells[4]).toMatchObject({ v: null });
    expect(model.rows[0]!.entry).toBeUndefined();
  });

  it('attaches the same shared-record entry to every row, once per table, when the record exists', async () => {
    await db.insert(mataKuliahTable).values({ prodiId, kode: 'MK01', nama: 'Mata Kuliah Satu', sks: 3, semester: 1 });
    await db.insert(mataKuliahTable).values({ prodiId, kode: 'MK02', nama: 'Mata Kuliah Dua', sks: 2, semester: 2 });
    await insertKurikulum('submitted');
    const [kurikulum] = await db.select().from(kurikulumPemetaanTable).where(eq(kurikulumPemetaanTable.periodId, period.id));

    const model = await compileTable2b1IsiPembelajaran(db, { prodiId, period, mode: 'preview' });

    expect(model.rows).toHaveLength(2);
    for (const row of model.rows) {
      expect(row.entry).toEqual({ entityType: 'kurikulum_pemetaan', id: kurikulum!.id, status: 'submitted' });
    }
  });
});
