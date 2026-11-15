import { eq } from 'drizzle-orm';
import { requireCapability } from '../../../auth/require-capability';
import { mataKuliahTable } from '../../../db/tables/mata-kuliah.table';
import { mkDosenTable } from '../../../db/tables/mk-dosen.table';
import { dosenTable } from '../../../db/tables/dosen.table';
import { db } from '../../../db/client';

export type MataKuliahDetail = {
  id: string;
  kode: string;
  nama: string;
  sks: number;
  semester: number;
  active: boolean;
  pengampu: { id: string; nama: string; nidn: string }[];
};

export async function getMataKuliahQuery(id: string): Promise<MataKuliahDetail | null> {
  await requireCapability('master.manage');
  const [row] = await db.select().from(mataKuliahTable).where(eq(mataKuliahTable.id, id)).limit(1);
  if (!row) return null;

  const pengampu = await db
    .select({ id: dosenTable.id, nama: dosenTable.nama, nidn: dosenTable.nidn })
    .from(mkDosenTable)
    .innerJoin(dosenTable, eq(dosenTable.id, mkDosenTable.dosenId))
    .where(eq(mkDosenTable.mataKuliahId, id));

  return { id: row.id, kode: row.kode, nama: row.nama, sks: row.sks, semester: row.semester, active: !row.archivedAt, pengampu };
}
