import { and, eq } from 'drizzle-orm';
import type { db } from '../../../db/client';
import { tridharmaDosenTable } from '../../../db/tables/tridharma-dosen.table';

type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];

/**
 * Diseminasi's own owner is the linked PkM's current Ketua, never entered directly (PRD §8.30) —
 * resolved here, before `saveEntry` is ever called, since `saveEntry`'s `assertEntryAccess` (step
 * 2) runs before any `children` callback (step 4) could look it up from inside the transaction.
 * Returns `null` rather than throwing: a dangling `tridharmaId` with no Ketua row is impossible
 * through the UI (`saveTridharmaChildren` always writes exactly one `peran: 'ketua'` row), but the
 * foreign key alone does not guarantee it, and the caller is in a better position to turn `null`
 * into the right `DomainError`.
 */
export async function getTridharmaKetua(tx: typeof db | Tx, tridharmaId: string): Promise<string | null> {
  const [row] = await tx
    .select({ dosenId: tridharmaDosenTable.dosenId })
    .from(tridharmaDosenTable)
    .where(and(eq(tridharmaDosenTable.tridharmaId, tridharmaId), eq(tridharmaDosenTable.peran, 'ketua')))
    .limit(1);

  return row?.dosenId ?? null;
}
