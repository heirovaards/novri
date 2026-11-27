import { and, eq } from 'drizzle-orm';
import { canPerform } from '@shared/permissions/can-perform';
import type { SessionUser } from '@shared/types/session-user.type';
import type { db } from '../../../db/client';
import { mkDosenTable } from '../../../db/tables/mk-dosen.table';
import { DomainError } from '../../../shared/domain-error';

type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];

const forbidden = (): DomainError => new DomainError('FORBIDDEN', 'Hanya pengampu mata kuliah ini yang dapat mengubah.');

/**
 * TRD §13.3's curriculum-cell ownership check, self-contained the same way `assertEntryAccess`
 * is: a caller with `entries.manage_all` always passes, so every 2.B.1/2.B.3 cell action can
 * call this unconditionally instead of branching on capability first.
 *
 * `curriculum.edit_own` alone is not enough — the caller must also be the `mata_kuliah`'s
 * pengampu in `mk_dosen`. 2.B.2 never calls this: it is `entries.manage_all`-only by its own
 * screen gate.
 */
export async function assertMataKuliahPengampu(tx: Tx, user: SessionUser, mataKuliahId: string): Promise<void> {
  if (canPerform(user, 'entries.manage_all')) return;
  if (!canPerform(user, 'curriculum.edit_own')) throw forbidden();
  if (!user.dosenId) throw forbidden();

  const [row] = await tx
    .select({ id: mkDosenTable.id })
    .from(mkDosenTable)
    .where(and(eq(mkDosenTable.mataKuliahId, mataKuliahId), eq(mkDosenTable.dosenId, user.dosenId)))
    .limit(1);
  if (!row) throw forbidden();
}
