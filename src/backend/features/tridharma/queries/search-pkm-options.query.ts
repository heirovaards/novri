'use server';

import { and, eq, ilike, isNull } from 'drizzle-orm';
import { requireActor } from '../../../auth/require-actor';
import { db } from '../../../db/client';
import { tridharmaTable } from '../../../db/tables/tridharma.table';
import { getCurrentProdiId } from '../../../shared/get-current-prodi-id';

export type PkmOption = { id: string; label: string };

/**
 * The "PkM terkait" picker on Diseminasi/HKI PkM (PRD §8.26's PkM twin, Phase 13) — written now
 * alongside `searchPenelitianOptionsQuery` since both read the same shared `tridharma` table and
 * differ only in `kind`, the same reasoning `compileTridharmaTable` follows for its own two
 * registered compilers. Nothing in this phase calls it yet.
 */
export async function searchPkmOptionsQuery(search: string): Promise<PkmOption[]> {
  await requireActor();
  const prodiId = await getCurrentProdiId();
  const term = `%${search.trim()}%`;

  const records = await db
    .select({ id: tridharmaTable.id, judul: tridharmaTable.judul })
    .from(tridharmaTable)
    .where(and(eq(tridharmaTable.prodiId, prodiId), eq(tridharmaTable.kind, 'pkm'), isNull(tridharmaTable.deletedAt), ilike(tridharmaTable.judul, term)))
    .orderBy(tridharmaTable.judul)
    .limit(20);

  return records.map((record) => ({ id: record.id, label: record.judul ?? '—' }));
}
