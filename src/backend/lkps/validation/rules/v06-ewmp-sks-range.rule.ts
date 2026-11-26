import { computeEwmpTotal } from '../../compilers/helpers/compute-ewmp-total';
import type { Rule } from '../rule.type';

/**
 * V-06 (PRD §10, `[CONFIRM A-02]`): Total SKS outside the configured reasonable range (default
 * 12–16, Kaprodi's own setting) is a warning, not an error — the instrument accepts it, Kaprodi
 * just wants to see a note explaining why.
 *
 * Reads `ctx.settings.ewmpSksRange` rather than the default directly, so a Kaprodi who narrows or
 * widens the range in validation settings changes this rule immediately.
 */
export const ruleV06EwmpSksRange: Rule = {
  id: 'V-06',
  severity: 'warning',
  appliesTo: ['ewmp'],
  check: (ctx) => {
    const total = computeEwmpTotal(ctx.row as Parameters<typeof computeEwmpTotal>[0]);
    if (total === null) return Promise.resolve(null);

    const { min, max } = ctx.settings.ewmpSksRange;
    if (total >= min && total <= max) return Promise.resolve(null);

    return Promise.resolve({ ruleId: 'V-06', severity: 'warning', message: `Total SKS ${total} di luar rentang ${min}–${max}.` });
  },
};
