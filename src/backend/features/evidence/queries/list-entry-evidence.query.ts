import { and, eq } from 'drizzle-orm';
import type { EntityType } from '@shared/types/entity-type.type';
import type { FileRef } from '@shared/types/file-ref.type';
import { requireSessionUser } from '../../../auth/require-session-user';
import { db } from '../../../db/client';
import { evidenceLinkTable } from '../../../db/tables/evidence-link.table';
import { fileTable } from '../../../db/tables/file.table';

export type EntryEvidenceFile = FileRef & { slot: string };

/** Every file linked to one entry, across all its slots. Tabel 1.B has three; everything else has one. */
export async function listEntryEvidenceQuery(entityType: EntityType, entityId: string): Promise<EntryEvidenceFile[]> {
  await requireSessionUser();

  return db
    .select({ id: fileTable.id, name: fileTable.originalName, size: fileTable.sizeBytes, mime: fileTable.mime, slot: evidenceLinkTable.slot })
    .from(evidenceLinkTable)
    .innerJoin(fileTable, eq(fileTable.id, evidenceLinkTable.fileId))
    .where(and(eq(evidenceLinkTable.entityType, entityType), eq(evidenceLinkTable.entityId, entityId)))
    .orderBy(evidenceLinkTable.slot, evidenceLinkTable.createdAt);
}
