import { and, eq, isNull, ne } from 'drizzle-orm';
import { db } from '../../../db/client';
import { uppsProgramTable } from '../../../db/tables/upps-program.table';
import { DomainError } from '../../../shared/domain-error';

/** V-24's own wording, so the user reads the same sentence whichever layer catches the clash. */
const message = 'Hanya satu program studi yang dapat ditandai sebagai program studi ini.';

/**
 * PRD §8.2: at most one row per period may be flagged "Program studi ini".
 *
 * V-24 owns this rule, but it cannot reach it through `saveEntry`: `upps_program` carries a
 * partial unique index on `(period_id) where is_self and deleted_at is null`, and `saveEntry`
 * writes the row before it runs the rules, so a second flagged row dies on the index with a raw
 * Postgres error instead of V-24's message. Checking before the write is what turns that into a
 * `VALIDATION_FAILED` carrying V-24's violation.
 *
 * The index also makes this a hard refusal for "Simpan Draf", not only for "Ajukan": a draft row
 * cannot hold a duplicate flag either.
 */
export async function assertSingleSelfProgram(args: { periodId: string; isSelf: boolean; excludeId?: string }): Promise<void> {
  if (!args.isSelf) return;

  const conditions = [eq(uppsProgramTable.periodId, args.periodId), eq(uppsProgramTable.isSelf, true), isNull(uppsProgramTable.deletedAt)];
  if (args.excludeId) conditions.push(ne(uppsProgramTable.id, args.excludeId));

  const [other] = await db
    .select({ id: uppsProgramTable.id })
    .from(uppsProgramTable)
    .where(and(...conditions))
    .limit(1);
  if (!other) return;

  throw new DomainError('VALIDATION_FAILED', message, { violations: [{ ruleId: 'V-24', severity: 'error', field: 'isSelf', message }] });
}
