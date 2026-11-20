import { and, eq, isNull } from 'drizzle-orm';
import type { EntryStatus } from '@shared/types/entry-status.type';
import { requireCapability } from '../../../auth/require-capability';
import { db } from '../../../db/client';
import { uppsProgramTable } from '../../../db/tables/upps-program.table';
import { getCurrentProdiId } from '../../../shared/get-current-prodi-id';

export type ProgramStudiUppsDetail = {
  id: string;
  jenisProgram: string | null;
  namaPs: string | null;
  peringkatId: string | null;
  skNomor: string | null;
  skTanggal: string | null;
  tanggalKadaluarsa: string | null;
  isSelf: boolean;
  jumlahMahasiswaTs: number | null;
  status: EntryStatus;
  rowVersion: number;
  returnNote: string | null;
};

/**
 * One row of Daftar Program Studi di UPPS for its form, or `null` when the id is unknown, belongs
 * to another prodi or has been deleted.
 *
 * The row is addressed by id rather than by period: the sheet is opened from a list that already
 * narrowed to the active period, and answering `null` for an id outside the prodi is what keeps
 * one prodi's entries invisible to another.
 */
export async function getProgramStudiUppsQuery(id: string): Promise<ProgramStudiUppsDetail | null> {
  await requireCapability('entries.manage_all');
  const prodiId = await getCurrentProdiId();

  const [row] = await db
    .select()
    .from(uppsProgramTable)
    .where(and(eq(uppsProgramTable.id, id), eq(uppsProgramTable.prodiId, prodiId), isNull(uppsProgramTable.deletedAt)))
    .limit(1);
  if (!row) return null;

  return {
    id: row.id,
    jenisProgram: row.jenisProgram,
    namaPs: row.namaPs,
    peringkatId: row.peringkatId,
    skNomor: row.skNomor,
    skTanggal: row.skTanggal,
    tanggalKadaluarsa: row.tanggalKadaluarsa,
    isSelf: row.isSelf,
    jumlahMahasiswaTs: row.jumlahMahasiswaTs,
    status: row.status,
    rowVersion: row.rowVersion,
    returnNote: row.returnNote,
  };
}
