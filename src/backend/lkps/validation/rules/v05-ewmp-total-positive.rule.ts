import { computeEwmpTotal } from '../../compilers/helpers/compute-ewmp-total';
import type { Rule } from '../rule.type';

/**
 * V-05 (PRD §10, §8.8): Total SKS must be greater than 0.
 *
 * A row missing one or more of the seven SKS fields has nothing to total: `computeEwmpTotal`
 * returns `null` there, and that gap is V-01's to report, not this rule's — reporting it twice
 * would put two messages on the same missing data.
 */
export const ruleV05EwmpTotalPositive: Rule = {
  id: 'V-05',
  severity: 'error',
  appliesTo: ['ewmp'],
  check: (ctx) => {
    const total = computeEwmpTotal(ctx.row as Parameters<typeof computeEwmpTotal>[0]);
    if (total === null || total > 0) return Promise.resolve(null);

    return Promise.resolve({ ruleId: 'V-05', severity: 'error', message: 'Total SKS harus lebih dari 0.' });
  },
};
