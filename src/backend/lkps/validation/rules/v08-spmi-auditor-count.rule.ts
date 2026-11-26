import type { Rule } from '../rule.type';

type SpmiRow = { certified?: number | string | null; nonCertified?: number | string | null; jumlahAuditor?: number | string | null };

/**
 * V-08 (PRD §10, §8.10): Certified + Non Certified must equal Jumlah Auditor Mutu Internal.
 *
 * Any of the three missing is V-01's gap, not this rule's — a count cannot be compared to a
 * count that is not there yet.
 */
export const ruleV08SpmiAuditorCount: Rule = {
  id: 'V-08',
  severity: 'error',
  appliesTo: ['spmi_unit'],
  check: (ctx) => {
    const row = ctx.row as SpmiRow;
    if (row.certified === null || row.certified === undefined || row.nonCertified === null || row.nonCertified === undefined || row.jumlahAuditor === null || row.jumlahAuditor === undefined) {
      return Promise.resolve(null);
    }

    const certified = Number(row.certified);
    const nonCertified = Number(row.nonCertified);
    const jumlahAuditor = Number(row.jumlahAuditor);
    if ([certified, nonCertified, jumlahAuditor].some(Number.isNaN)) return Promise.resolve(null);

    const sum = certified + nonCertified;
    if (sum === jumlahAuditor) return Promise.resolve(null);

    return Promise.resolve({
      ruleId: 'V-08',
      severity: 'error',
      field: 'certified',
      message: `Jumlah certified + non-certified (${sum}) harus sama dengan jumlah auditor (${jumlahAuditor}).`,
    });
  },
};
