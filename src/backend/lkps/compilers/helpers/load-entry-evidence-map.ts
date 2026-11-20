import { and, eq, inArray } from 'drizzle-orm';
import type { EntityType } from '@shared/types/entity-type.type';
import { evidenceLinkTable } from '../../../db/tables/evidence-link.table';
import { fileTable } from '../../../db/tables/file.table';
import type { db } from '../../../db/client';

type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];

/**
 * Every entry's evidence files for one table, in one query, keyed by entry id and then by slot.
 * A compiler that looked a file up per row would issue one query per line of an official table.
 *
 * An entry with no files is absent from the map rather than present and empty, so a caller reads
 * `map.get(id)?.[slot] ?? []` and gets the same answer either way.
 */
export async function loadEntryEvidenceMap(tx: typeof db | Tx, entityType: EntityType, entryIds: string[]): Promise<Map<string, Record<string, { fileId: string; name: string }[]>>> {
  const map = new Map<string, Record<string, { fileId: string; name: string }[]>>();
  if (entryIds.length === 0) return map;

  const links = await tx
    .select({ entityId: evidenceLinkTable.entityId, slot: evidenceLinkTable.slot, fileId: fileTable.id, name: fileTable.originalName })
    .from(evidenceLinkTable)
    .innerJoin(fileTable, eq(fileTable.id, evidenceLinkTable.fileId))
    .where(and(eq(evidenceLinkTable.entityType, entityType), inArray(evidenceLinkTable.entityId, entryIds)));

  for (const link of links) {
    const bySlot = map.get(link.entityId) ?? {};
    bySlot[link.slot] = [...(bySlot[link.slot] ?? []), { fileId: link.fileId, name: link.name }];
    map.set(link.entityId, bySlot);
  }

  return map;
}
