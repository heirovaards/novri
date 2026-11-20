'use server';

import { and, eq, getTableColumns } from 'drizzle-orm';
import type { PgColumn } from 'drizzle-orm/pg-core';
import type { ActionResult } from '@shared/types/action-result.type';
import type { EntryStatus } from '@shared/types/entry-status.type';
import { verifyEntriesSchema } from '@shared/schemas/verification/verify-entries.schema';
import { requireActorCapability } from '../../../auth/require-actor-capability';
import { runAction } from '../../../shared/run-action';
import { withActor } from '../../../shared/with-actor';
import { DomainError } from '../../../shared/domain-error';
import { getCurrentProdiId } from '../../../shared/get-current-prodi-id';
import { getEntityConfig } from '../../../lkps/workflow/get-entity-config';
import { loadEntry } from '../../../lkps/workflow/load-entry';
import { transitionEntryStatus } from '../../../lkps/workflow/transition-entry-status';
import { revalidateTablePaths } from '../../../lkps/workflow/revalidate-table-paths';
import { assertPeriodOpen } from '../../period/lib/assert-period-open';
import { logAppEvent } from '../../audit/lib/log-app-event';

const staleMessage = 'Data telah diubah oleh pengguna lain. Muat ulang untuk melihat versi terbaru.';

/**
 * Verify one entry or many (FR-09.3), atomically (FR-09.5).
 *
 * Every ref is loaded and checked before the first write, and a single bad one throws, so the
 * caller either verifies everything it selected or nothing at all. The transaction would roll a
 * late failure back anyway; checking first means the all-or-nothing promise does not depend on
 * that, and the client gets one message rather than a partial result it has to reconcile.
 *
 * No per-row report of which ref failed: by the time the user sees it the list has refreshed and
 * the row is gone from the queue, so naming it would point at something no longer there.
 */
export async function verifyEntriesAction(input: unknown): Promise<ActionResult<{ verifiedCount: number }>> {
  return runAction(async () => {
    const actor = await requireActorCapability('entries.verify');
    const prodiId = await getCurrentProdiId();
    const { entries } = verifyEntriesSchema.parse(input);

    const result = await withActor(actor.id, async (tx) => {
      await assertPeriodOpen(tx, prodiId);

      const loaded = [];
      for (const ref of entries) {
        const entry = await loadEntry(tx, { entityType: ref.entityType, id: ref.id, prodiId });
        if (!entry) throw new DomainError('NOT_FOUND', 'Entri tidak ditemukan.');

        if (entry.row.status !== 'submitted') throw new DomainError('CONFLICT', staleMessage);
        if (Number(entry.row.rowVersion ?? 1) !== ref.rowVersion) throw new DomainError('CONFLICT', staleMessage);

        loaded.push({ ref, row: entry.row });
      }

      for (const { ref, row } of loaded) {
        const config = getEntityConfig(ref.entityType);
        const patch = transitionEntryStatus({ current: row.status as EntryStatus, transition: 'verify', user: actor });

        const columns = getTableColumns(config.table) as Record<string, PgColumn | undefined>;
        const idColumn = columns.id;
        const prodiColumn = columns.prodiId;
        if (!idColumn || !prodiColumn) throw new DomainError('UNEXPECTED', `Tabel entitas ${ref.entityType} tidak memakai workflowColumns().`);

        await tx
          .update(config.table)
          .set({ ...patch, updatedBy: actor.id, updatedAt: new Date(), rowVersion: ref.rowVersion + 1 })
          .where(and(eq(idColumn, ref.id), eq(prodiColumn, prodiId)));

        await logAppEvent(tx, { action: 'verify', actorUserId: actor.id, entityType: ref.entityType, entityId: ref.id, prodiId });
      }

      return { verifiedCount: loaded.length };
    });

    for (const entityType of new Set(entries.map((ref) => ref.entityType))) revalidateTablePaths(entityType);
    return result;
  });
}
