import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { ResolvedPeriod } from '@shared/types/period.type';
import { getTestDb } from '../../../../../tests/helpers/get-test-db';
import { clearEntryTables } from '../../../../../tests/helpers/clear-entry-tables';
import { seedAcademicYears } from '../../../db/seed/seed-academic-years';
import { seedOrganisation } from '../../../db/seed/seed-organisation';
import { resolvePeriodYears } from '../../../features/period/lib/resolve-period-years';
import { academicYearTable } from '../../../db/tables/academic-year.table';
import { mhsAsalTable } from '../../../db/tables/mhs-asal.table';
import { mhsAsalTahunTable } from '../../../db/tables/mhs-asal-tahun.table';
import { mhsDataTable } from '../../../db/tables/mhs-data.table';
import { prodiTable } from '../../../db/tables/prodi.table';
import type { RuleCtx } from '../rule.type';
import { ruleV12AsalVsMahasiswaBaru } from './v12-asal-vs-mahasiswa-baru.rule';

const db = getTestDb();
let prodiId: string;
let period: ResolvedPeriod;

const baruRow = {
  dayaTampung: 100,
  pendaftar: 50,
  pendaftarAfirmasi: 5,
  pendaftarKk: 2,
  baruRegDiterima: 20,
  baruRegAfirmasi: 3,
  baruRegKk: 1,
  baruRplDiterima: 2,
  baruRplAfirmasi: 0,
  baruRplKk: 0,
  aktifRegDiterima: 0,
  aktifRegAfirmasi: 0,
  aktifRegKk: 0,
  aktifRplDiterima: 0,
  aktifRplAfirmasi: 0,
  aktifRplKk: 0,
};

function ctxFor(row: Record<string, unknown>): RuleCtx {
  return { tx: db as unknown as RuleCtx['tx'], prodiId, period, entityType: 'mhs_asal', row, evidence: {}, settings: { ewmpSksRange: { min: 12, max: 16 } } };
}

beforeAll(async () => {
  await seedOrganisation(db);
  await seedAcademicYears(db);
  const [prodi] = await db.select({ id: prodiTable.id }).from(prodiTable).limit(1);
  prodiId = prodi!.id;
  const [tsYear] = await db.select({ id: academicYearTable.id }).from(academicYearTable).where(eq(academicYearTable.startYear, 2023));
  period = await resolvePeriodYears(db, { id: 'period-v12', status: 'open', instrumentVersion: '1', tsYearId: tsYear!.id, createdAt: new Date(), lockedAt: null });
});

beforeEach(async () => {
  await db.delete(mhsAsalTahunTable);
  await db.delete(mhsAsalTable);
  await db.delete(mhsDataTable);
  // 26 (= computeTotalMahasiswaBaru(baruRow)) is the verified Total Mahasiswa Baru for TS-1.
  await db.insert(mhsDataTable).values({ prodiId, academicYearId: period.ts1.id, status: 'verified', ...baruRow });
});

afterAll(async () => {
  await db.delete(mhsAsalTahunTable);
  await db.delete(mhsAsalTable);
  await db.delete(mhsDataTable);
  await clearEntryTables();
});

async function insertAsal(status: 'draft' | 'submitted' | 'verified', jumlahTs1: number, kategori: 'kota_lain' | 'provinsi_lain' = 'kota_lain'): Promise<string> {
  const [row] = await db.insert(mhsAsalTable).values({ prodiId, kategori, status }).returning({ id: mhsAsalTable.id });
  await db.insert(mhsAsalTahunTable).values({ mhsAsalId: row!.id, academicYearId: period.ts1.id, jumlah: jumlahTs1 });
  return row!.id;
}

describe('ruleV12AsalVsMahasiswaBaru', () => {
  it('passes when the sum of submitted/verified entries matches Total Mahasiswa Baru', async () => {
    const id = await insertAsal('submitted', 26);
    expect(await ruleV12AsalVsMahasiswaBaru.check(ctxFor({ id }))).toBeNull();
  });

  it('warns when the sum differs from Total Mahasiswa Baru', async () => {
    const id = await insertAsal('submitted', 10);
    expect(await ruleV12AsalVsMahasiswaBaru.check(ctxFor({ id }))).toEqual({
      ruleId: 'V-12',
      severity: 'warning',
      message: 'Jumlah asal mahasiswa TS-1 (10) berbeda dari total mahasiswa baru di Tabel 2.A.1 (26).',
    });
  });

  it('includes a draft entry only when it is the one being saved', async () => {
    await insertAsal('draft', 20, 'provinsi_lain');
    const id = await insertAsal('submitted', 6);
    // The other draft (20) is excluded; only this entry's own 6 counts, matching the verified total of 26 only once both are counted — so this is a mismatch on its own.
    expect(await ruleV12AsalVsMahasiswaBaru.check(ctxFor({ id }))).toEqual({
      ruleId: 'V-12',
      severity: 'warning',
      message: 'Jumlah asal mahasiswa TS-1 (6) berbeda dari total mahasiswa baru di Tabel 2.A.1 (26).',
    });
  });

  it('sums every submitted/verified entry across the table, not just the one being saved', async () => {
    await insertAsal('verified', 20, 'provinsi_lain');
    const id = await insertAsal('submitted', 6);
    expect(await ruleV12AsalVsMahasiswaBaru.check(ctxFor({ id }))).toBeNull();
  });

  it('is skipped, not warned, for a year 2.A.1 has no verified entry for', async () => {
    await db.delete(mhsDataTable);
    const id = await insertAsal('submitted', 999);
    expect(await ruleV12AsalVsMahasiswaBaru.check(ctxFor({ id }))).toBeNull();
  });
});
