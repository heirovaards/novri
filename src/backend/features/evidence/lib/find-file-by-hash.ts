import { and, eq } from 'drizzle-orm';
import { db } from '../../../db/client';
import { fileTable } from '../../../db/tables/file.table';

export type StoredFile = { id: string; originalName: string; mime: string; sizeBytes: number; storageKey: string };

export async function findFileByHash(prodiId: string, sha256: string): Promise<StoredFile | null> {
  const [row] = await db
    .select({ id: fileTable.id, originalName: fileTable.originalName, mime: fileTable.mime, sizeBytes: fileTable.sizeBytes, storageKey: fileTable.storageKey })
    .from(fileTable)
    .where(and(eq(fileTable.prodiId, prodiId), eq(fileTable.sha256, sha256)))
    .limit(1);

  return row ?? null;
}
