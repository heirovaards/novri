'use server';

import { and, eq, ilike, isNull, or } from 'drizzle-orm';
import { requireActor } from '../../../auth/require-actor';
import { mahasiswaTable } from '../../../db/tables/mahasiswa.table';
import { db } from '../../../db/client';
import { getCurrentProdiId } from '../../../shared/get-current-prodi-id';

export type MahasiswaOption = { id: string; nama: string; nim: string };

export async function searchMahasiswaOptionsQuery(search: string): Promise<MahasiswaOption[]> {
  await requireActor();
  const prodiId = await getCurrentProdiId();
  const term = `%${search.trim()}%`;

  return db
    .select({ id: mahasiswaTable.id, nama: mahasiswaTable.nama, nim: mahasiswaTable.nim })
    .from(mahasiswaTable)
    .where(and(eq(mahasiswaTable.prodiId, prodiId), isNull(mahasiswaTable.archivedAt), or(ilike(mahasiswaTable.nama, term), ilike(mahasiswaTable.nim, term))))
    .orderBy(mahasiswaTable.nama)
    .limit(20);
}
