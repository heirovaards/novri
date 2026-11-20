'use server';

import { canPerform } from '@shared/permissions/can-perform';
import type { ActionResult } from '@shared/types/action-result.type';
import type { EntryStatus } from '@shared/types/entry-status.type';
import { entryRefSchema } from '@shared/schemas/verification/entry-ref.schema';
import { requireActorCapability } from '../../../auth/require-actor-capability';
import { assertEntryAccess } from '../../../auth/assert-entry-access';
import { runAction } from '../../../shared/run-action';
import { withActor } from '../../../shared/with-actor';
import { DomainError } from '../../../shared/domain-error';
import { getCurrentProdiId } from '../../../shared/get-current-prodi-id';
import { getEntityConfig } from '../../../lkps/workflow/get-entity-config';
import { loadEntry } from '../../../lkps/workflow/load-entry';
import { softDeleteEntry } from '../../../lkps/workflow/soft-delete-entry';
import { revalidateTablePaths } from '../../../lkps/workflow/revalidate-table-paths';
import { assertPeriodOpen } from '../../period/lib/assert-period-open';
import { logAppEvent } from '../../audit/lib/log-app-event';

/** PRD §7.1: a submitted or verified entry is only Admin Prodi's and Kaprodi's to delete. */
const needsManageAll = new Set<EntryStatus>(['submitted', 'verified']);

/**
 * "Hapus" (PRD §7.1's two delete rows), as a soft delete.
 *
 * Two permission tiers, not one: a `draft` or `returned` entry may be deleted by its owner, so a
 * DTPR can clear up their own work, while a `submitted` or `verified` one needs
 * `entries.manage_all` — a DTPR is refused on their own row once it has left their hands, which
 * is the point of the second row in that table.
 *
 * PRD §7.2 rule 4 is `blocksDeleteWhenLinked` on the entity's config, undefined everywhere in
 * this phase because nothing can create a linking row before phases 09–11. The call is written
 * now so the phase that adds a link only has to fill the hook in.
 *
 * `softDeleteEntry` stamps `deleted_at` and drops the evidence links; the files stay in the
 * library (FR-10.10) and the children stay with the parent, hidden by it.
 */
export async function deleteEntryAction(input: unknown): Promise<ActionResult<void>> {
  return runAction(async () => {
    const actor = await requireActorCapability('entries.manage_own');
    const prodiId = await getCurrentProdiId();
    const data = entryRefSchema.parse(input);
    const config = getEntityConfig(data.entityType);

    await withActor(actor.id, async (tx) => {
      await assertPeriodOpen(tx, prodiId);

      const entry = await loadEntry(tx, { entityType: data.entityType, id: data.id, prodiId });
      if (!entry) throw new DomainError('NOT_FOUND', 'Entri tidak ditemukan.');

      assertEntryAccess(actor, config, (entry.row.ownerDosenId as string | null) ?? null);

      const status = entry.row.status as EntryStatus;
      if (needsManageAll.has(status) && !canPerform(actor, 'entries.manage_all')) {
        throw new DomainError('FORBIDDEN', 'Entri yang sudah diajukan hanya dapat dihapus oleh Admin Prodi atau Kaprodi.');
      }

      if (Number(entry.row.rowVersion ?? 1) !== data.rowVersion) {
        throw new DomainError('CONFLICT', 'Data telah diubah oleh pengguna lain. Muat ulang untuk melihat versi terbaru.');
      }

      const linkedCount = (await config.blocksDeleteWhenLinked?.(tx, entry.row)) ?? 0;
      if (linkedCount > 0) throw new DomainError('IN_USE', `Entri ini masih ditautkan oleh ${linkedCount} entri lain.`);

      await softDeleteEntry(tx, { entityType: data.entityType, id: data.id, prodiId });
      await logAppEvent(tx, { action: 'delete', actorUserId: actor.id, entityType: data.entityType, entityId: data.id, prodiId, meta: { status } });
    });

    revalidateTablePaths(data.entityType);
  });
}
