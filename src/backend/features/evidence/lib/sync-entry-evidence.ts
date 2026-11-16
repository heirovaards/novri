import { and, eq, inArray } from 'drizzle-orm';
import type { EntityType } from '@shared/types/entity-type.type';
import type { db } from '../../../db/client';
import { evidenceLinkTable } from '../../../db/tables/evidence-link.table';
import { fileTable } from '../../../db/tables/file.table';
import { DomainError } from '../../../shared/domain-error';

type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];

export type SyncEntryEvidenceParams = {
  prodiId: string;
  entityType: EntityType;
  entityId: string;
  slot: string;
  fileIds: string[];
  actorId: string;
};

/**
 * Makes one entry+slot's links match `fileIds` exactly. Unlinking never deletes the file —
 * only `deleteUnlinkedFileAction` does that.
 */
export async function syncEntryEvidence(tx: Tx, params: SyncEntryEvidenceParams): Promise<void> {
  const wanted = [...new Set(params.fileIds)];

  if (wanted.length > 0) {
    const owned = await tx
      .select({ id: fileTable.id })
      .from(fileTable)
      .where(and(eq(fileTable.prodiId, params.prodiId), inArray(fileTable.id, wanted)));

    if (owned.length !== wanted.length) {
      throw new DomainError('INVALID_INPUT', 'Berkas bukti tidak ditemukan untuk program studi ini.');
    }
  }

  const existing = await tx
    .select({ fileId: evidenceLinkTable.fileId })
    .from(evidenceLinkTable)
    .where(and(eq(evidenceLinkTable.entityType, params.entityType), eq(evidenceLinkTable.entityId, params.entityId), eq(evidenceLinkTable.slot, params.slot)));

  const existingIds = new Set(existing.map((row) => row.fileId));
  const toInsert = wanted.filter((fileId) => !existingIds.has(fileId));
  const toRemove = [...existingIds].filter((fileId) => !wanted.includes(fileId));

  if (toInsert.length > 0) {
    await tx.insert(evidenceLinkTable).values(toInsert.map((fileId) => ({ fileId, entityType: params.entityType, entityId: params.entityId, slot: params.slot, createdBy: params.actorId })));
  }

  if (toRemove.length > 0) {
    await tx
      .delete(evidenceLinkTable)
      .where(and(eq(evidenceLinkTable.entityType, params.entityType), eq(evidenceLinkTable.entityId, params.entityId), eq(evidenceLinkTable.slot, params.slot), inArray(evidenceLinkTable.fileId, toRemove)));
  }
}
