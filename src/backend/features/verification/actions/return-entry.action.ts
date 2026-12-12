'use server';

import { and, eq, getTableColumns } from 'drizzle-orm';
import type { PgColumn } from 'drizzle-orm/pg-core';
import type { ActionResult } from '@shared/types/action-result.type';
import type { EntryStatus } from '@shared/types/entry-status.type';
import { returnEntrySchema } from '@shared/schemas/verification/return-entry.schema';
import { requireActorCapability } from '../../../auth/require-actor-capability';
import { runAction } from '../../../shared/run-action';
import { withActor } from '../../../shared/with-actor';
import { DomainError } from '../../../shared/domain-error';
import { getCurrentProdiId } from '../../../shared/get-current-prodi-id';
import { getTableDefinition } from '../../../lkps/registry/get-table-definition';
import { getEntityConfig } from '../../../lkps/workflow/get-entity-config';
import { loadEntry } from '../../../lkps/workflow/load-entry';
import { transitionEntryStatus } from '../../../lkps/workflow/transition-entry-status';
import { revalidateTablePaths } from '../../../lkps/workflow/revalidate-table-paths';
import { assertPeriodOpen } from '../../period/lib/assert-period-open';
import { logAppEvent } from '../../audit/lib/log-app-event';
import { dispatchWorkflowNotification } from '../../notifications/lib/dispatch-workflow-notification';

/**
 * "Kembalikan" (FR-09.3): send one submitted entry back to its owner with a note.
 *
 * The note's ten-character minimum is enforced twice and deliberately so — `returnEntrySchema`
 * rejects it at the edge with a field error the form can show, and `transitionEntryStatus`
 * refuses it again as the state machine's own precondition. Neither is redundant: the schema
 * cannot be reached by a caller holding only a patch, and the state machine cannot produce a
 * field error.
 *
 * Returning clears the previous verification fields (PRD §7.2 rule 2); the patch carries that.
 */
export async function returnEntryAction(input: unknown): Promise<ActionResult<void>> {
  return runAction(async () => {
    const actor = await requireActorCapability('entries.verify');
    const prodiId = await getCurrentProdiId();
    const data = returnEntrySchema.parse(input);
    const config = getEntityConfig(data.entityType);

    const notificationMeta = await withActor(actor.id, async (tx) => {
      await assertPeriodOpen(tx, prodiId);

      const entry = await loadEntry(tx, { entityType: data.entityType, id: data.id, prodiId });
      if (!entry) throw new DomainError('NOT_FOUND', 'Entri tidak ditemukan.');

      if (Number(entry.row.rowVersion ?? 1) !== data.rowVersion) {
        throw new DomainError('CONFLICT', 'Data telah diubah oleh pengguna lain. Muat ulang untuk melihat versi terbaru.');
      }

      const patch = transitionEntryStatus({ current: entry.row.status as EntryStatus, transition: 'return', user: actor, note: data.note });

      const columns = getTableColumns(config.table) as Record<string, PgColumn | undefined>;
      const idColumn = columns.id;
      const prodiColumn = columns.prodiId;
      if (!idColumn || !prodiColumn) throw new DomainError('UNEXPECTED', `Tabel entitas ${data.entityType} tidak memakai workflowColumns().`);

      await tx
        .update(config.table)
        .set({ ...patch, updatedBy: actor.id, updatedAt: new Date(), rowVersion: data.rowVersion + 1 })
        .where(and(eq(idColumn, data.id), eq(prodiColumn, prodiId)));

      await logAppEvent(tx, { action: 'return', actorUserId: actor.id, entityType: data.entityType, entityId: data.id, prodiId });

      const firstCode = config.tableCodes(entry.row)[0];
      const tableDef = firstCode ? getTableDefinition(firstCode) : null;
      return {
        ownerDosenId: (entry.row.ownerDosenId as string | null | undefined) ?? null,
        submittedBy: (entry.row.submittedBy as string | null | undefined) ?? null,
        tableLabel: tableDef ? `Tabel ${tableDef.code} (${tableDef.title})` : undefined,
      };
    });

    revalidateTablePaths(data.entityType);

    await dispatchWorkflowNotification({
      kind: 'returned',
      prodiId,
      entityType: data.entityType,
      entityId: data.id,
      ownerDosenId: notificationMeta.ownerDosenId,
      submittedBy: notificationMeta.submittedBy,
      actorUserId: actor.id,
      actorName: actor.name,
      note: data.note,
      tableLabel: notificationMeta.tableLabel,
    });
  });
}
