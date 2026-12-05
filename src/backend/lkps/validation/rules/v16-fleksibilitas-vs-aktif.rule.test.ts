import { eq } from 'drizzle-orm';
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import type { ResolvedPeriod } from '@shared/types/period.type';
import { getTestDb } from '../../../../../tests/helpers/get-test-db';
import { clearEntryTables } from '../../../../../tests/helpers/clear-entry-tables';
import { seedAcademicYears } from '../../../db/seed/seed-academic-years';
import { seedOrganisation } from '../../../db/seed/seed-organisation';
import { resolvePeriodYears } from '../../../features/period/lib/resolve-period-years';
import { academicYearTable } from '../../../db/tables/academic-year.table';
import { fleksibilitasTable } from '../../../db/tables/fleksibilitas.table';
import { fleksibilitasTahunTable } from '../../../db/tables/fleksibilitas-tahun.table';
import { mhsDataTable } from '../../../db/tables/mhs-data.table';
import { prodiTable } from '../../../db/tables/prodi.table';
import { refOptionTable } from '../../../db/tables/ref-option.table';
import type { RuleCtx } from '../rule.type';
import { ruleV16FleksibilitasVsAktif } from './v16-fleksibilitas-vs-aktif.rule';

const db = getTestDb();
let prodiId: string;
let period: ResolvedPeriod;
let bentukId: string;

const aktifRow = {
  dayaTampung: 100,
  pendaftar: 50,
  pendaftarAfirmasi: 0,
  pendaftarKk: 0,
  baruRegDiterima: 0,
  baruRegAfirmasi: 0,
  baruRegKk: 0,
  baruRplDiterima: 0,
  baruRplAfirmasi: 0,
  baruRplKk: 0,
  // Total Mahasiswa Aktif = 30 (= computeTotalMahasiswaAktif).
  aktifRegDiterima: 20,
  aktifRegAfirmasi: 5,
  aktifRegKk: 0,
  aktifRplDiterima: 5,
  aktifRplAfirmasi: 0,
  aktifRplKk: 0,
};

function ctxFor(row: Record<string, unknown>): RuleCtx {
  return { tx: db as unknown as RuleCtx['tx'], prodiId, period, entityType: 'fleksibilitas', row, evidence: {}, settings: { ewmpSksRange: { min: 12, max: 16 } } };
}

async function insertFleksibilitas(amounts: Record<'ts2' | 'ts1' | 'ts', number>): Promise<string> {
  const [row] = await db.insert(fleksibilitasTable).values({ prodiId, bentukId }).returning({ id: fleksibilitasTable.id });
  const id = row!.id;
  await db.insert(fleksibilitasTahunTable).values([
    { fleksibilitasId: id, academicYearId: period.ts2.id, jumlah: amounts.ts2 },
    { fleksibilitasId: id, academicYearId: period.ts1.id, jumlah: amounts.ts1 },
    { fleksibilitasId: id, academicYearId: period.ts.id, jumlah: amounts.ts },
  ]);
  return id;
}

beforeAll(async () => {
  await seedOrganisation(db);
  await seedAcademicYears(db);
  const [prodi] = await db.select({ id: prodiTable.id }).from(prodiTable).limit(1);
  prodiId = prodi!.id;
  const [tsYear] = await db.select({ id: academicYearTable.id }).from(academicYearTable).where(eq(academicYearTable.startYear, 2023));
  period = await resolvePeriodYears(db, { id: 'period-v16', status: 'open', instrumentVersion: '1', tsYearId: tsYear!.id, createdAt: new Date(), lockedAt: null });
  const [bentuk] = await db.insert(refOptionTable).values({ type: 'bentuk_pembelajaran', label: 'Daring', sort: 1 }).returning({ id: refOptionTable.id });
  bentukId = bentuk!.id;
});

beforeAll(async () => {
  await db.delete(mhsDataTable);
  await db.insert(mhsDataTable).values({ prodiId, academicYearId: period.ts.id, status: 'verified', ...aktifRow });
});

afterEach(async () => {
  await db.delete(fleksibilitasTahunTable);
  await db.delete(fleksibilitasTable);
});

afterAll(async () => {
  await db.delete(mhsDataTable);
  await db.delete(refOptionTable);
  await clearEntryTables();
});

describe('ruleV16FleksibilitasVsAktif', () => {
  it('passes when the year amount is within Total Mahasiswa Aktif', async () => {
    const id = await insertFleksibilitas({ ts2: 0, ts1: 0, ts: 20 });
    expect(await ruleV16FleksibilitasVsAktif.check(ctxFor({ id, bentukId }))).toBeNull();
  });

  it('fails when the TS amount exceeds Total Mahasiswa Aktif', async () => {
    const id = await insertFleksibilitas({ ts2: 0, ts1: 0, ts: 40 });
    const violations = await ruleV16FleksibilitasVsAktif.check(ctxFor({ id, bentukId }));
    expect(violations).toEqual([{ ruleId: 'V-16', severity: 'error', message: `Jumlah mahasiswa Daring ${period.ts.label} (40) melebihi mahasiswa aktif (30).` }]);
  });

  it('is skipped, not failed, for a year 2.A.1 has no verified entry for', async () => {
    const id = await insertFleksibilitas({ ts2: 999, ts1: 0, ts: 0 });
    expect(await ruleV16FleksibilitasVsAktif.check(ctxFor({ id, bentukId }))).toBeNull();
  });

  it('falls back to the custom label when there is no reference option', async () => {
    const [row] = await db.insert(fleksibilitasTable).values({ prodiId, labelCustom: 'Blended' }).returning({ id: fleksibilitasTable.id });
    await db.insert(fleksibilitasTahunTable).values({ fleksibilitasId: row!.id, academicYearId: period.ts.id, jumlah: 40 });
    const violations = await ruleV16FleksibilitasVsAktif.check(ctxFor({ id: row!.id, bentukId: null, labelCustom: 'Blended' }));
    expect(violations).toMatchObject([{ message: `Jumlah mahasiswa Blended ${period.ts.label} (40) melebihi mahasiswa aktif (30).` }]);
  });
});
