import { eq } from 'drizzle-orm';
import { requireCapability } from '../../../auth/require-capability';
import { dosenTable } from '../../../db/tables/dosen.table';
import { db } from '../../../db/client';
import { getCurrentProdiId } from '../../../shared/get-current-prodi-id';

export type DosenRow = {
  id: string;
  nidn: string;
  nama: string;
  pendidikanTerakhir: string | null;
  jabatanFungsional: string | null;
  active: boolean;
};

export async function listDosenQuery(): Promise<DosenRow[]> {
  await requireCapability('master.manage');
  const prodiId = await getCurrentProdiId();

  const rows = await db.select().from(dosenTable).where(eq(dosenTable.prodiId, prodiId)).orderBy(dosenTable.nama);

  return rows.map((row) => ({
    id: row.id,
    nidn: row.nidn,
    nama: row.nama,
    pendidikanTerakhir: row.pendidikanTerakhir,
    jabatanFungsional: row.jabatanFungsional,
    active: !row.archivedAt,
  }));
}
