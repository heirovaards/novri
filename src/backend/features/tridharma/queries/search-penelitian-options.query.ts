'use server';

import { and, eq, ilike, isNull } from 'drizzle-orm';
import { requireActor } from '../../../auth/require-actor';
import { db } from '../../../db/client';
import { tridharmaTable } from '../../../db/tables/tridharma.table';
import { getCurrentProdiId } from '../../../shared/get-current-prodi-id';

export type PenelitianOption = { id: string; label: string };

/**
 * The "Penelitian terkait" picker on Publikasi/HKI (PRD §8.25/§8.26, optional link): live
 * `tridharma` rows of `kind: 'penelitian'`, matched on Judul. Not filtered by status — a row
 * still being drafted can already be picked, same as `searchDosenOptionsQuery` offers every live
 * Dosen regardless of their own entries' status.
 */
export async function searchPenelitianOptionsQuery(search: string): Promise<PenelitianOption[]> {
  await requireActor();
  const prodiId = await getCurrentProdiId();
  const term = `%${search.trim()}%`;

  const records = await db
    .select({ id: tridharmaTable.id, judul: tridharmaTable.judul })
    .from(tridharmaTable)
    .where(and(eq(tridharmaTable.prodiId, prodiId), eq(tridharmaTable.kind, 'penelitian'), isNull(tridharmaTable.deletedAt), ilike(tridharmaTable.judul, term)))
    .orderBy(tridharmaTable.judul)
    .limit(20);

  return records.map((record) => ({ id: record.id, label: record.judul ?? '—' }));
}
