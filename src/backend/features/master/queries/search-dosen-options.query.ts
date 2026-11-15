'use server';

import { and, eq, ilike, isNull, or } from 'drizzle-orm';
import { requireActor } from '../../../auth/require-actor';
import { dosenTable } from '../../../db/tables/dosen.table';
import { dosenYearTable } from '../../../db/tables/dosen-year.table';
import { db } from '../../../db/client';
import { getCurrentProdiId } from '../../../shared/get-current-prodi-id';

export type DosenOption = { id: string; nama: string; nidn: string };

export async function searchDosenOptionsQuery(search: string, dtprAtYearId?: string): Promise<DosenOption[]> {
  await requireActor();
  const prodiId = await getCurrentProdiId();
  const term = `%${search.trim()}%`;

  const query = db
    .select({ id: dosenTable.id, nama: dosenTable.nama, nidn: dosenTable.nidn })
    .from(dosenTable)
    .$dynamic();

  const conditions = [eq(dosenTable.prodiId, prodiId), isNull(dosenTable.archivedAt), or(ilike(dosenTable.nama, term), ilike(dosenTable.nidn, term))];

  if (dtprAtYearId) {
    return query
      .innerJoin(dosenYearTable, and(eq(dosenYearTable.dosenId, dosenTable.id), eq(dosenYearTable.academicYearId, dtprAtYearId), eq(dosenYearTable.isDtpr, true)))
      .where(and(...conditions))
      .orderBy(dosenTable.nama)
      .limit(20);
  }

  return query
    .where(and(...conditions))
    .orderBy(dosenTable.nama)
    .limit(20);
}
