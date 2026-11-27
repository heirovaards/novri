import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { ResolvedPeriod } from '@shared/types/period.type';
import { getTestDb } from '../../../../../tests/helpers/get-test-db';
import { clearEntryTables } from '../../../../../tests/helpers/clear-entry-tables';
import { seedAcademicYears } from '../../../db/seed/seed-academic-years';
import { seedOrganisation } from '../../../db/seed/seed-organisation';
import { resolvePeriodYears } from '../../../features/period/lib/resolve-period-years';
import { academicYearTable } from '../../../db/tables/academic-year.table';
import { mhsDataTable } from '../../../db/tables/mhs-data.table';
import { prodiTable } from '../../../db/tables/prodi.table';
import type { RuleCtx } from '../rule.type';
import { ruleV13KondisiVsCohort } from './v13-kondisi-vs-cohort.rule';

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
  return { tx: db as unknown as RuleCtx['tx'], prodiId, period, entityType: 'mhs_kondisi', row, evidence: {}, settings: { ewmpSksRange: { min: 12, max: 16 } } };
}

beforeAll(async () => {
  await seedOrganisation(db);
  await seedAcademicYears(db);
  const [prodi] = await db.select({ id: prodiTable.id }).from(prodiTable).limit(1);
  prodiId = prodi!.id;
  const [tsYear] = await db.select({ id: academicYearTable.id }).from(academicYearTable).where(eq(academicYearTable.startYear, 2023));
  period = await resolvePeriodYears(db, { id: 'period-v13', status: 'open', instrumentVersion: '1', tsYearId: tsYear!.id, createdAt: new Date(), lockedAt: null });
});

beforeEach(async () => {
  await db.delete(mhsDataTable);
  // Mahasiswa Baru of the TS-1 cohort is 26 (= computeTotalMahasiswaBaru(baruRow)).
  await db.insert(mhsDataTable).values({ prodiId, academicYearId: period.ts1.id, status: 'verified', ...baruRow });
});

afterAll(async () => {
  await db.delete(mhsDataTable);
  await clearEntryTables();
});

describe('ruleV13KondisiVsCohort', () => {
  it('passes when Aktif + Lulus + DO is within the cohort Mahasiswa Baru', async () => {
    expect(await ruleV13KondisiVsCohort.check(ctxFor({ cohortYearId: period.ts1.id, aktifTs: 20, lulusTs: 3, doTs: 2 }))).toBeNull();
  });

  it('fails when Aktif + Lulus + DO exceeds the cohort Mahasiswa Baru', async () => {
    expect(await ruleV13KondisiVsCohort.check(ctxFor({ cohortYearId: period.ts1.id, aktifTs: 20, lulusTs: 5, doTs: 5 }))).toEqual({
      ruleId: 'V-13',
      severity: 'error',
      message: 'Jumlah aktif + lulus + DO (30) melebihi mahasiswa baru angkatan (26).',
    });
  });

  it('is skipped, not failed, for a cohort 2.A.1 has no verified entry for', async () => {
    expect(await ruleV13KondisiVsCohort.check(ctxFor({ cohortYearId: period.ts2.id, aktifTs: 999, lulusTs: 999, doTs: 999 }))).toBeNull();
  });

  it('leaves a missing field to V-01 rather than comparing against nothing', async () => {
    expect(await ruleV13KondisiVsCohort.check(ctxFor({ cohortYearId: period.ts1.id, aktifTs: null, lulusTs: 5, doTs: 5 }))).toBeNull();
  });
});
