'use server';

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

/**
 * "Hapus" (PRD §7.1, §5 D-21), as a soft delete. Under D-21 every role holds `entries.manage_all`,
 * so any role may soft-delete entries of any status while the period is open, unless linked by
 * another entry (`blocksDeleteWhenLinked`, PRD §7.2 rule 4).
 *
 * `softDeleteEntry` stamps `deleted_at` and drops the evidence links; the files stay in the
 * library (FR-10.10) and the children stay with the parent, hidden by it.
 */
export async function deleteEntryAction(input: unknown): Promise<ActionResult<void>> {
  return runAction(async () => {
    const actor = await requireActorCapability('entries.manage_all');
    const prodiId = await getCurrentProdiId();
    const data = entryRefSchema.parse(input);
    const config = getEntityConfig(data.entityType);

    await withActor(actor.id, async (tx) => {
      await assertPeriodOpen(tx, prodiId);

      const entry = await loadEntry(tx, { entityType: data.entityType, id: data.id, prodiId });
      if (!entry) throw new DomainError('NOT_FOUND', 'Entri tidak ditemukan.');

      assertEntryAccess(actor, config, (entry.row.ownerDosenId as string | null) ?? null);

      const status = entry.row.status as EntryStatus;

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
