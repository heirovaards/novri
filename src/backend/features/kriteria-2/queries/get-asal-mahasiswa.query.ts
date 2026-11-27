import { and, eq, isNull } from 'drizzle-orm';
import type { AsalMahasiswa } from '@shared/constants/asal-mahasiswa-values';
import type { EntryStatus } from '@shared/types/entry-status.type';
import type { FileRef } from '@shared/types/file-ref.type';
import { requireCapability } from '../../../auth/require-capability';
import { db } from '../../../db/client';
import { mhsAsalTable } from '../../../db/tables/mhs-asal.table';
import { mhsAsalTahunTable } from '../../../db/tables/mhs-asal-tahun.table';
import { listEntryEvidenceQuery } from '../../evidence/queries/list-entry-evidence.query';
import { getCurrentProdiId } from '../../../shared/get-current-prodi-id';

export type AsalMahasiswaDetail = {
  id: string;
  kategori: AsalMahasiswa;
  rincian: string | null;
  /** Keyed by `academic_year_id`, matching `yearValuesSchema`; only years with a stored count appear. */
  years: Record<string, number | null>;
  buktiFiles: FileRef[];
  status: EntryStatus;
  rowVersion: number;
  returnNote: string | null;
};

/**
 * One row of Tabel 2.A.2 Keragaman Asal Mahasiswa for its form, or `null` when the id is unknown,
 * belongs to another prodi or has been deleted.
 */
export async function getAsalMahasiswaQuery(id: string): Promise<AsalMahasiswaDetail | null> {
  await requireCapability('entries.manage_all');
  const prodiId = await getCurrentProdiId();

  const [row] = await db
    .select()
    .from(mhsAsalTable)
    .where(and(eq(mhsAsalTable.id, id), eq(mhsAsalTable.prodiId, prodiId), isNull(mhsAsalTable.deletedAt)))
    .limit(1);
  if (!row) return null;

  const [years, evidenceFiles] = await Promise.all([
    db.select({ academicYearId: mhsAsalTahunTable.academicYearId, jumlah: mhsAsalTahunTable.jumlah }).from(mhsAsalTahunTable).where(eq(mhsAsalTahunTable.mhsAsalId, id)),
    listEntryEvidenceQuery('mhs_asal', id),
  ]);

  const yearMap: Record<string, number | null> = {};
  for (const year of years) yearMap[year.academicYearId] = year.jumlah;

  return {
    id: row.id,
    kategori: row.kategori,
    rincian: row.rincian,
    years: yearMap,
    buktiFiles: evidenceFiles.filter((file) => file.slot === 'bukti').map(({ id, name, size, mime }) => ({ id, name, size, mime })),
    status: row.status,
    rowVersion: row.rowVersion,
    returnNote: row.returnNote,
  };
}
