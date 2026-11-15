'use server';

import { and, eq, ilike, isNull } from 'drizzle-orm';
import { requireActor } from '../../../auth/require-actor';
import { mitraTable } from '../../../db/tables/mitra.table';
import { db } from '../../../db/client';
import { getCurrentProdiId } from '../../../shared/get-current-prodi-id';

export type MitraOption = { id: string; nama: string };

export async function searchMitraOptionsQuery(search: string): Promise<MitraOption[]> {
  await requireActor();
  const prodiId = await getCurrentProdiId();
  const term = `%${search.trim()}%`;

  return db
    .select({ id: mitraTable.id, nama: mitraTable.nama })
    .from(mitraTable)
    .where(and(eq(mitraTable.prodiId, prodiId), isNull(mitraTable.archivedAt), ilike(mitraTable.nama, term)))
    .orderBy(mitraTable.nama)
    .limit(20);
}
