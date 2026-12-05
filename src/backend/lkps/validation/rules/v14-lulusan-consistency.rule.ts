import type { RuleViolation } from '@shared/types/action-result.type';
import type { Rule } from '../rule.type';

type LulusanRow = {
  jumlahLulusan?: number | string | null;
  jumlahTerlacak?: number | string | null;
  infokom?: number | string | null;
  nonInfokom?: number | string | null;
  multinasional?: number | string | null;
  nasional?: number | string | null;
  wirausaha?: number | string | null;
};

const toNumber = (value: number | string | null | undefined): number | null => {
  if (value === null || value === undefined) return null;
  const num = Number(value);
  return Number.isNaN(num) ? null : num;
};

/**
 * V-14 (PRD §10, §8.17): three containment checks on one Data Lulusan row — a subset count may
 * never exceed the whole it is drawn from. Each comparison is independent, so a row may fail more
 * than one at once; a missing operand just skips that one comparison (V-01's gap, not this
 * rule's), same convention as V-09.
 */
export const ruleV14LulusanConsistency: Rule = {
  id: 'V-14',
  severity: 'error',
  appliesTo: ['lulusan'],
  check: (ctx) => {
    const row = ctx.row as LulusanRow;
    const jumlahLulusan = toNumber(row.jumlahLulusan);
    const jumlahTerlacak = toNumber(row.jumlahTerlacak);
    const infokom = toNumber(row.infokom);
    const nonInfokom = toNumber(row.nonInfokom);
    const multinasional = toNumber(row.multinasional);
    const nasional = toNumber(row.nasional);
    const wirausaha = toNumber(row.wirausaha);

    const violations: RuleViolation[] = [];

    if (jumlahTerlacak !== null && jumlahLulusan !== null && jumlahTerlacak > jumlahLulusan) {
      violations.push({ ruleId: 'V-14', severity: 'error', field: 'jumlahTerlacak', message: `Jumlah lulusan yang terlacak (${jumlahTerlacak}) melebihi jumlah lulusan (${jumlahLulusan}).` });
    }

    if (infokom !== null && nonInfokom !== null && jumlahTerlacak !== null) {
      const totalBidang = infokom + nonInfokom;
      if (totalBidang > jumlahTerlacak) {
        violations.push({ ruleId: 'V-14', severity: 'error', field: 'infokom', message: `Profesi kerja bidang Infokom dan NON Infokom (${totalBidang}) melebihi jumlah lulusan yang terlacak (${jumlahTerlacak}).` });
      }
    }

    if (multinasional !== null && nasional !== null && wirausaha !== null && jumlahTerlacak !== null) {
      const totalLingkup = multinasional + nasional + wirausaha;
      if (totalLingkup > jumlahTerlacak) {
        violations.push({ ruleId: 'V-14', severity: 'error', field: 'multinasional', message: `Lingkup tempat kerja (multinasional, nasional, wirausaha) (${totalLingkup}) melebihi jumlah lulusan yang terlacak (${jumlahTerlacak}).` });
      }
    }

    return Promise.resolve(violations.length > 0 ? violations : null);
  },
};
