import { eq } from 'drizzle-orm';
import { requireCapability } from '../../../auth/require-capability';
import { mahasiswaTable } from '../../../db/tables/mahasiswa.table';
import { db } from '../../../db/client';

export type MahasiswaDetail = {
  id: string;
  nim: string;
  nama: string;
  angkatanYearId: string;
  jalur: 'reguler' | 'rpl';
  isAfirmasi: boolean;
  isKebutuhanKhusus: boolean;
  status: 'aktif' | 'lulus' | 'cuti' | 'mengundurkan_diri' | 'do';
  active: boolean;
};

export async function getMahasiswaQuery(id: string): Promise<MahasiswaDetail | null> {
  await requireCapability('master.manage');
  const [row] = await db.select().from(mahasiswaTable).where(eq(mahasiswaTable.id, id)).limit(1);
  if (!row) return null;

  return {
    id: row.id,
    nim: row.nim,
    nama: row.nama,
    angkatanYearId: row.angkatanYearId,
    jalur: row.jalur,
    isAfirmasi: row.isAfirmasi,
    isKebutuhanKhusus: row.isKebutuhanKhusus,
    status: row.status,
    active: !row.archivedAt,
  };
}
