import { eq } from 'drizzle-orm';
import { requireCapability } from '../../../auth/require-capability';
import { mahasiswaTable } from '../../../db/tables/mahasiswa.table';
import { academicYearTable } from '../../../db/tables/academic-year.table';
import { db } from '../../../db/client';
import { getCurrentProdiId } from '../../../shared/get-current-prodi-id';

export type MahasiswaRow = {
  id: string;
  nim: string;
  nama: string;
  angkatanLabel: string;
  jalur: 'reguler' | 'rpl';
  isAfirmasi: boolean;
  isKebutuhanKhusus: boolean;
  status: 'aktif' | 'lulus' | 'cuti' | 'mengundurkan_diri' | 'do';
  active: boolean;
};

export async function listMahasiswaQuery(): Promise<MahasiswaRow[]> {
  await requireCapability('master.manage');
  const prodiId = await getCurrentProdiId();

  const rows = await db
    .select({
      id: mahasiswaTable.id,
      nim: mahasiswaTable.nim,
      nama: mahasiswaTable.nama,
      angkatanLabel: academicYearTable.label,
      jalur: mahasiswaTable.jalur,
      isAfirmasi: mahasiswaTable.isAfirmasi,
      isKebutuhanKhusus: mahasiswaTable.isKebutuhanKhusus,
      status: mahasiswaTable.status,
      archivedAt: mahasiswaTable.archivedAt,
    })
    .from(mahasiswaTable)
    .innerJoin(academicYearTable, eq(academicYearTable.id, mahasiswaTable.angkatanYearId))
    .where(eq(mahasiswaTable.prodiId, prodiId))
    .orderBy(mahasiswaTable.nama);

  return rows.map((row) => ({ ...row, active: !row.archivedAt }));
}
