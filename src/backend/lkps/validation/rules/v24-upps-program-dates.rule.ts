import { and, eq, isNull, ne } from 'drizzle-orm';
import type { RuleViolation } from '@shared/types/action-result.type';
import { uppsProgramTable } from '../../../db/tables/upps-program.table';
import type { Rule } from '../rule.type';

/**
 * V-24 (PRD §10, §8.2): a program studi row's accreditation must expire after it was granted,
 * and at most one row per period may be flagged "Program studi ini".
 *
 * The second half is a cross-row check, so it reads the period's other rows rather than this one:
 * it is the only thing that can tell a legitimate tick from a second one. The row being saved is
 * excluded by id, which is what lets the same row be re-submitted without accusing itself.
 */
export const ruleV24UppsProgramDates: Rule = {
  id: 'V-24',
  severity: 'error',
  appliesTo: ['upps_program'],
  check: async (ctx) => {
    const row = ctx.row as { id?: string; periodId?: string | null; skTanggal?: string | null; tanggalKadaluarsa?: string | null; isSelf?: boolean | null };
    const violations: RuleViolation[] = [];

    // Both dates missing is V-01's to report; only an actual pair can be out of order.
    if (row.skTanggal && row.tanggalKadaluarsa && row.tanggalKadaluarsa <= row.skTanggal) {
      violations.push({ ruleId: 'V-24', severity: 'error', field: 'tanggalKadaluarsa', message: 'Tanggal kedaluwarsa harus setelah tanggal SK.' });
    }

    if (row.isSelf && row.id && row.periodId) {
      const [other] = await ctx.tx
        .select({ id: uppsProgramTable.id })
        .from(uppsProgramTable)
        .where(and(eq(uppsProgramTable.periodId, row.periodId), eq(uppsProgramTable.isSelf, true), ne(uppsProgramTable.id, row.id), isNull(uppsProgramTable.deletedAt)))
        .limit(1);

      if (other) {
        violations.push({ ruleId: 'V-24', severity: 'error', field: 'isSelf', message: 'Hanya satu program studi yang dapat ditandai sebagai program studi ini.' });
      }
    }

    return violations.length === 0 ? null : violations;
  },
};
