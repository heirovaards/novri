import type { Rule } from '../rule.type';

type MhsDataRow = {
  dayaTampung?: number | string | null;
  baruRegDiterima?: number | string | null;
  baruRegAfirmasi?: number | string | null;
  baruRegKk?: number | string | null;
};

/**
 * V-11 (PRD §10, §8.11): a warning when Mahasiswa Baru Reguler (the sum of its own three
 * columns — RPL is not part of this comparison) exceeds Daya Tampung. Any of the four fields
 * missing is V-01's gap, not this rule's.
 */
export const ruleV11RegulerVsDayaTampung: Rule = {
  id: 'V-11',
  severity: 'warning',
  appliesTo: ['mhs_data'],
  check: (ctx) => {
    const row = ctx.row as MhsDataRow;
    const fields = [row.dayaTampung, row.baruRegDiterima, row.baruRegAfirmasi, row.baruRegKk];
    if (fields.some((field) => field === null || field === undefined)) return Promise.resolve(null);

    const [dayaTampung, diterima, afirmasi, kk] = fields.map((field) => Number(field));
    if ([dayaTampung, diterima, afirmasi, kk].some(Number.isNaN)) return Promise.resolve(null);

    const regulerBaru = diterima! + afirmasi! + kk!;
    if (regulerBaru <= dayaTampung!) return Promise.resolve(null);

    return Promise.resolve({ ruleId: 'V-11', severity: 'warning', message: `Mahasiswa baru reguler (${regulerBaru}) melebihi daya tampung (${dayaTampung}).` });
  },
};
