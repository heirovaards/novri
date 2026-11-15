import { eq } from 'drizzle-orm';
import type { AnyPgColumn, PgTable } from 'drizzle-orm/pg-core';
import { DomainError } from '../../../shared/domain-error';
import { db } from '../../../db/client';

type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];

/**
 * Not called anywhere yet: this phase never offers a hard delete, only archive (which is always
 * allowed). Built now, per TRD §7.12, for a future hard-delete action to reuse — each master's own
 * caller supplies the specific {table, column} foreign-key checks relevant to it.
 */
export async function assertMasterNotReferenced(
  tx: typeof db | Tx,
  params: { id: string; entityLabel: string; checks: { table: PgTable; column: AnyPgColumn }[] },
): Promise<void> {
  for (const check of params.checks) {
    const [row] = await tx.select({ id: check.column }).from(check.table).where(eq(check.column, params.id)).limit(1);
    if (row) throw new DomainError('IN_USE', `${params.entityLabel} tidak dapat dihapus karena masih digunakan.`);
  }
}
