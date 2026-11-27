import type { RuleViolation } from '@shared/types/action-result.type';
import type { Rule } from '../rule.type';

type MhsDataRow = { pendaftar?: number | string | null; pendaftarAfirmasi?: number | string | null; pendaftarKk?: number | string | null };

/**
 * V-09 (PRD §10, §8.11): Pendaftar Afirmasi and Pendaftar Kebutuhan Khusus are subsets of
 * Pendaftar, so neither may exceed it. A missing value is V-01's gap, not this rule's — a count
 * cannot be compared to a count that is not there yet.
 */
export const ruleV09PendaftarSubsets: Rule = {
  id: 'V-09',
  severity: 'error',
  appliesTo: ['mhs_data'],
  check: (ctx) => {
    const row = ctx.row as MhsDataRow;
    if (row.pendaftar === null || row.pendaftar === undefined) return Promise.resolve(null);
    const pendaftar = Number(row.pendaftar);
    if (Number.isNaN(pendaftar)) return Promise.resolve(null);

    const message = 'Pendaftar afirmasi/kebutuhan khusus tidak boleh melebihi jumlah pendaftar.';
    const violations: RuleViolation[] = [];

    if (row.pendaftarAfirmasi !== null && row.pendaftarAfirmasi !== undefined) {
      const afirmasi = Number(row.pendaftarAfirmasi);
      if (!Number.isNaN(afirmasi) && afirmasi > pendaftar) violations.push({ ruleId: 'V-09', severity: 'error', field: 'pendaftarAfirmasi', message });
    }

    if (row.pendaftarKk !== null && row.pendaftarKk !== undefined) {
      const kk = Number(row.pendaftarKk);
      if (!Number.isNaN(kk) && kk > pendaftar) violations.push({ ruleId: 'V-09', severity: 'error', field: 'pendaftarKk', message });
    }

    return Promise.resolve(violations.length > 0 ? violations : null);
  },
};
