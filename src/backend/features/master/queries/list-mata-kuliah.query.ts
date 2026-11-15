import { eq } from 'drizzle-orm';
import { requireCapability } from '../../../auth/require-capability';
import { mataKuliahTable } from '../../../db/tables/mata-kuliah.table';
import { db } from '../../../db/client';
import { getCurrentProdiId } from '../../../shared/get-current-prodi-id';

export type MataKuliahRow = { id: string; kode: string; nama: string; sks: number; semester: number; active: boolean };

export async function listMataKuliahQuery(): Promise<MataKuliahRow[]> {
  await requireCapability('master.manage');
  const prodiId = await getCurrentProdiId();

  const rows = await db.select().from(mataKuliahTable).where(eq(mataKuliahTable.prodiId, prodiId)).orderBy(mataKuliahTable.kode);

  return rows.map((row) => ({ id: row.id, kode: row.kode, nama: row.nama, sks: row.sks, semester: row.semester, active: !row.archivedAt }));
}
