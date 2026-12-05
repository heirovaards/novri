import { eq } from 'drizzle-orm';
import type { RuleViolation } from '@shared/types/action-result.type';
import { kepuasanItemTable } from '../../../db/tables/kepuasan-item.table';
import type { Rule } from '../rule.type';

const TOLERANCE = 0.5;

/**
 * V-15 (PRD §10, §8.18): each of the seven `kepuasan_item` rows must sum to 100% across its four
 * percentage columns, within ±0.5 (PRD's own tolerance, since a human-entered split rarely lands
 * on exactly 100.0). The percentages live on the child rows, not on `kepuasan_survey` itself, so
 * this rule reads them directly by `surveyId` — `saveEntry` writes children before running rules
 * (TRD §3.4 steps 4 then 6/7), same as V-12/V-13 reading already-persisted child data. Unlike a
 * `warning` rule, V-15 is `error` and may report every failing row at once, not just the first.
 */
export const ruleV15KepuasanSums100: Rule = {
  id: 'V-15',
  severity: 'error',
  appliesTo: ['kepuasan_survey'],
  check: async (ctx) => {
    const surveyId = (ctx.row as { id?: string }).id;
    if (!surveyId) return null;

    const items = await ctx.tx.select().from(kepuasanItemTable).where(eq(kepuasanItemTable.surveyId, surveyId));

    const violations: RuleViolation[] = [];
    for (const item of items) {
      const values = [item.pctSangatBaik, item.pctBaik, item.pctCukup, item.pctKurang];
      if (values.some((value) => value === null)) continue;

      const sum = values.reduce((total, value) => total + Number(value), 0);
      if (Math.abs(sum - 100) <= TOLERANCE) continue;

      violations.push({ ruleId: 'V-15', severity: 'error', field: `kepuasanItem:${item.kemampuan}`, message: `Persentase ${item.kemampuan} berjumlah ${sum}%, seharusnya 100%.` });
    }

    return violations.length > 0 ? violations : null;
  },
};
