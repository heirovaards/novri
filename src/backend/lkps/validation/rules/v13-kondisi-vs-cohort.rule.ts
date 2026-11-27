import { loadVerifiedMhsData } from '../../../features/kriteria-2/lib/load-verified-mhs-data';
import type { Rule } from '../rule.type';

type MhsKondisiRow = { cohortYearId?: string | null; aktifTs?: number | string | null; lulusTs?: number | string | null; doTs?: number | string | null };

/**
 * V-13 (PRD §10, §8.13): Aktif + Lulus + DO must not exceed the cohort's Mahasiswa Baru, read
 * from 2.A.1's **verified** row for the cohort year via `loadVerifiedMhsData` — the same source
 * the form's "Mahasiswa Baru" `DerivedField` reads. Skipped, not failed, when that year has no
 * verified 2.A.1 entry (PRD §10's hint).
 */
export const ruleV13KondisiVsCohort: Rule = {
  id: 'V-13',
  severity: 'error',
  appliesTo: ['mhs_kondisi'],
  check: async (ctx) => {
    const row = ctx.row as MhsKondisiRow;
    if (!row.cohortYearId) return null;

    const fields = [row.aktifTs, row.lulusTs, row.doTs];
    if (fields.some((field) => field === null || field === undefined)) return null;

    const [aktif, lulus, doCount] = fields.map((field) => Number(field));
    if ([aktif, lulus, doCount].some(Number.isNaN)) return null;

    const verified = await loadVerifiedMhsData(ctx.tx, ctx.prodiId, [row.cohortYearId]);
    const comparator = verified[row.cohortYearId];
    if (!comparator) return null;

    const total = aktif! + lulus! + doCount!;
    if (total <= comparator.totalBaru) return null;

    return { ruleId: 'V-13', severity: 'error', message: `Jumlah aktif + lulus + DO (${total}) melebihi mahasiswa baru angkatan (${comparator.totalBaru}).` };
  },
};
