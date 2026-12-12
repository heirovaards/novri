'use server';

import { and, desc, eq, ilike, notExists } from 'drizzle-orm';
import type { FileRef } from '@shared/types/file-ref.type';
import { requireActorCapability } from '../../../auth/require-actor-capability';
import { getCurrentProdiId } from '../../../shared/get-current-prodi-id';
import { db } from '../../../db/client';
import { fileTable } from '../../../db/tables/file.table';
import { periodSnapshotTable } from '../../../db/tables/period-snapshot.table';

/** Backs "Pilih dari pustaka bukti" (PRD §5 D-21: every role sees the full prodi library). */
export async function searchEvidenceOptionsQuery(query: string): Promise<FileRef[]> {
  await requireActorCapability('evidence.view_all');
  const prodiId = await getCurrentProdiId();

  // Exclude immutable period snapshot workbooks so they are never offered as evidence links.
  const notSnapshotExport = notExists(
    db.select({ id: periodSnapshotTable.id }).from(periodSnapshotTable).where(eq(periodSnapshotTable.exportFileId, fileTable.id)),
  );

  const scope = [eq(fileTable.prodiId, prodiId), notSnapshotExport];
  if (query.trim() !== '') scope.push(ilike(fileTable.originalName, `%${query.trim()}%`));

  return db
    .select({ id: fileTable.id, name: fileTable.originalName, size: fileTable.sizeBytes, mime: fileTable.mime })
    .from(fileTable)
    .where(and(...scope))
    .orderBy(desc(fileTable.createdAt))
    .limit(20);
}
