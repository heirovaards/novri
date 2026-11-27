import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { ResolvedPeriod } from '@shared/types/period.type';
import { getTestDb } from '../../../../../tests/helpers/get-test-db';
import { seedOrganisation } from '../../../db/seed/seed-organisation';
import { cplTable } from '../../../db/tables/cpl.table';
import { cplPlTable } from '../../../db/tables/cpl-pl.table';
import { cpmkTable } from '../../../db/tables/cpmk.table';
import { cpmkMkTable } from '../../../db/tables/cpmk-mk.table';
import { mataKuliahTable } from '../../../db/tables/mata-kuliah.table';
import { mkPlTable } from '../../../db/tables/mk-pl.table';
import { prodiTable } from '../../../db/tables/prodi.table';
import { profilLulusanTable } from '../../../db/tables/profil-lulusan.table';
import type { RuleCtx } from '../rule.type';
import { ruleV23KurikulumCoverage } from './v23-kurikulum-coverage.rule';

const db = getTestDb();
let prodiId: string;

const dummyYear = { id: 'year-v23', label: 'TS' as const, startYear: 2026 };
const period: ResolvedPeriod = { id: 'period-v23', status: 'open', instrumentVersion: '1', createdAt: new Date(), lockedAt: null, ts3: dummyYear, ts2: dummyYear, ts1: dummyYear, ts: dummyYear };

function ctxFor(): RuleCtx {
  return { tx: db as unknown as RuleCtx['tx'], prodiId, period, entityType: 'kurikulum_pemetaan', row: { id: 'kp-1' }, evidence: {}, settings: { ewmpSksRange: { min: 12, max: 16 } } };
}

beforeAll(async () => {
  await seedOrganisation(db);
  const [prodi] = await db.select({ id: prodiTable.id }).from(prodiTable).limit(1);
  prodiId = prodi!.id;
});

async function clearScoped(): Promise<void> {
  await db.delete(cpmkMkTable);
  await db.delete(cplPlTable);
  await db.delete(mkPlTable);
  await db.delete(cpmkTable);
  await db.delete(cplTable);
  await db.delete(mataKuliahTable);
  await db.delete(profilLulusanTable);
}

beforeEach(clearScoped);

// Without this, the last test's fixtures (cpmk, cpl, mata_kuliah) outlive the file and break
// whichever test file runs next — `beforeEach` only cleans up before a test, not after the
// file's last one.
afterAll(clearScoped);

describe('ruleV23KurikulumCoverage', () => {
  it('passes when there is nothing to map', async () => {
    expect(await ruleV23KurikulumCoverage.check(ctxFor())).toBeNull();
  });

  it('passes when every active Mata Kuliah, CPL and CPMK is mapped', async () => {
    const [mk] = await db.insert(mataKuliahTable).values({ prodiId, kode: 'MK01', nama: 'MK', sks: 3, semester: 1 }).returning({ id: mataKuliahTable.id });
    const [pl] = await db.insert(profilLulusanTable).values({ prodiId, kode: 'PL1', deskripsi: 'PL', sort: 1 }).returning({ id: profilLulusanTable.id });
    const [cpl] = await db.insert(cplTable).values({ prodiId, kode: 'CPL1', deskripsi: 'CPL', sort: 1 }).returning({ id: cplTable.id });
    const [cpmk] = await db.insert(cpmkTable).values({ cplId: cpl!.id, kode: 'CPMK1.1', deskripsi: 'CPMK', sort: 1 }).returning({ id: cpmkTable.id });
    await db.insert(mkPlTable).values({ mataKuliahId: mk!.id, profilLulusanId: pl!.id });
    await db.insert(cplPlTable).values({ cplId: cpl!.id, profilLulusanId: pl!.id });
    await db.insert(cpmkMkTable).values({ cpmkId: cpmk!.id, mataKuliahId: mk!.id });

    expect(await ruleV23KurikulumCoverage.check(ctxFor())).toBeNull();
  });

  it('names only the Mata Kuliah clause when only that one is unmapped', async () => {
    await db.insert(mataKuliahTable).values({ prodiId, kode: 'MK01', nama: 'MK', sks: 3, semester: 1 });

    expect(await ruleV23KurikulumCoverage.check(ctxFor())).toEqual({ ruleId: 'V-23', severity: 'warning', message: '1 mata kuliah belum terpetakan sepenuhnya.' });
  });

  it('combines all three clauses into one violation when all three are unmapped', async () => {
    await db.insert(mataKuliahTable).values({ prodiId, kode: 'MK01', nama: 'MK', sks: 3, semester: 1 });
    const [cpl] = await db.insert(cplTable).values({ prodiId, kode: 'CPL1', deskripsi: 'CPL', sort: 1 }).returning({ id: cplTable.id });
    await db.insert(cpmkTable).values({ cplId: cpl!.id, kode: 'CPMK1.1', deskripsi: 'CPMK', sort: 1 });

    const result = await ruleV23KurikulumCoverage.check(ctxFor());

    expect(result).not.toBeNull();
    expect(Array.isArray(result)).toBe(false);
    expect((result as { message: string }).message).toBe('1 mata kuliah, 1 CPL dan 1 CPMK belum terpetakan sepenuhnya.');
  });
});
