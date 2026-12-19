import { and, asc, eq, inArray, isNull } from 'drizzle-orm';
import { requireCapability } from '../../../auth/require-capability';
import { db } from '../../../db/client';
import { mataKuliahTable } from '../../../db/tables/mata-kuliah.table';
import { mkPlTable } from '../../../db/tables/mk-pl.table';
import { profilLulusanTable } from '../../../db/tables/profil-lulusan.table';
import { getCurrentProdiId } from '../../../shared/get-current-prodi-id';

export type IsiPembelajaranMatrixRow = {
  id: string;
  kode: string;
  nama: string;
  sks: number;
  semester: number;
  disabled: boolean;
};

export type IsiPembelajaranMatrixColumn = { id: string; kode: string };

export type IsiPembelajaranMatrixData = {
  rows: IsiPembelajaranMatrixRow[];
  columns: IsiPembelajaranMatrixColumn[];
  /** `mataKuliahId::profilLulusanId` pairs currently mapped. */
  mapped: string[];
};

/**
 * TRD §7.6 / PRD §5 D-21: feeds `IsiPembelajaranMatrix`/`MatrixGrid` on 2.B.1. Every role holds
 * `entries.manage_all`, so all active courses are editable.
 */
export async function getIsiPembelajaranMatrixQuery(): Promise<IsiPembelajaranMatrixData> {
  await requireCapability('entries.manage_all');

  const prodiId = await getCurrentProdiId();

  const [mataKuliah, profilLulusan] = await Promise.all([
    db
      .select({ id: mataKuliahTable.id, kode: mataKuliahTable.kode, nama: mataKuliahTable.nama, sks: mataKuliahTable.sks, semester: mataKuliahTable.semester })
      .from(mataKuliahTable)
      .where(and(eq(mataKuliahTable.prodiId, prodiId), isNull(mataKuliahTable.archivedAt)))
      .orderBy(asc(mataKuliahTable.semester), asc(mataKuliahTable.kode)),
    db
      .select({ id: profilLulusanTable.id, kode: profilLulusanTable.kode })
      .from(profilLulusanTable)
      .where(and(eq(profilLulusanTable.prodiId, prodiId), isNull(profilLulusanTable.archivedAt)))
      .orderBy(asc(profilLulusanTable.kode)),
  ]);

  const mataKuliahIds = mataKuliah.map((row) => row.id);

  const mapped =
    mataKuliahIds.length === 0
      ? []
      : await db
          .select({ mataKuliahId: mkPlTable.mataKuliahId, profilLulusanId: mkPlTable.profilLulusanId })
          .from(mkPlTable)
          .where(inArray(mkPlTable.mataKuliahId, mataKuliahIds));

  return {
    rows: mataKuliah.map((row) => ({ ...row, disabled: false })),
    columns: profilLulusan,
    mapped: mapped.map((row) => `${row.mataKuliahId}::${row.profilLulusanId}`),
  };
}
