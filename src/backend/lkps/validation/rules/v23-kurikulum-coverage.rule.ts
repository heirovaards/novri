import { computeKurikulumCoverage } from '../../../features/kriteria-2/lib/compute-kurikulum-coverage';
import type { Rule } from '../rule.type';

/**
 * V-23 (PRD §8.16, §10): one combined warning for however many of the three coverage checks are
 * failing, never three separate violations — `warningNotes` is keyed by rule id alone (TRD
 * §14.1's invariant, confirmed with the user 2026-11-27), and V-24 is already taken by
 * `upps_program`, so there is no room for extra ids here even if there were a mechanism for them.
 * Each clause is omitted when its count is zero, so a single lagging category reads as one
 * sentence rather than "0 CPL belum terpetakan".
 */
export const ruleV23KurikulumCoverage: Rule = {
  id: 'V-23',
  severity: 'warning',
  appliesTo: ['kurikulum_pemetaan'],
  check: async (ctx) => {
    const coverage = await computeKurikulumCoverage(ctx.tx, ctx.prodiId);

    const clauses: string[] = [];
    if (coverage.mk.unmapped.length > 0) clauses.push(`${coverage.mk.unmapped.length} mata kuliah`);
    if (coverage.cpl.unmapped.length > 0) clauses.push(`${coverage.cpl.unmapped.length} CPL`);
    if (coverage.cpmk.unmapped.length > 0) clauses.push(`${coverage.cpmk.unmapped.length} CPMK`);
    if (clauses.length === 0) return null;

    return { ruleId: 'V-23', severity: 'warning', message: `${joinWithDan(clauses)} belum terpetakan sepenuhnya.` };
  },
};

function joinWithDan(clauses: string[]): string {
  if (clauses.length === 1) return clauses[0]!;
  return `${clauses.slice(0, -1).join(', ')} dan ${clauses.at(-1)}`;
}
