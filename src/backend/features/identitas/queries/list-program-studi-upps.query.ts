import { and, eq, isNull } from 'drizzle-orm';
import type { EntryStatus } from '@shared/types/entry-status.type';
import { requireCapability } from '../../../auth/require-capability';
import { db } from '../../../db/client';
import { refOptionTable } from '../../../db/tables/ref-option.table';
import { uppsProgramTable } from '../../../db/tables/upps-program.table';
import { getCurrentProdiId } from '../../../shared/get-current-prodi-id';
import { getActivePeriodQuery } from '../../period/queries/get-active-period.query';

export type ProgramStudiUppsRow = {
  id: string;
  jenisProgram: string | null;
  namaPs: string | null;
  peringkatId: string | null;
  peringkatLabel: string | null;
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
 * Every live row of Daftar Program Studi di UPPS in the active period, for `ProgramStudiUppsPanel`.
 *
 * Ordered by creation so the list does not reshuffle as rows are edited; the official table's
 * "No." column is the compiler's business, not this list's.
 */
export async function listProgramStudiUppsQuery(): Promise<ProgramStudiUppsRow[]> {
  await requireCapability('entries.manage_all');
  const period = await getActivePeriodQuery();
  if (!period) return [];

  const prodiId = await getCurrentProdiId();

  const rows = await db
    .select({ entry: uppsProgramTable, peringkatLabel: refOptionTable.label })
    .from(uppsProgramTable)
    .leftJoin(refOptionTable, eq(refOptionTable.id, uppsProgramTable.peringkatId))
    .where(and(eq(uppsProgramTable.prodiId, prodiId), eq(uppsProgramTable.periodId, period.id), isNull(uppsProgramTable.deletedAt)))
    .orderBy(uppsProgramTable.createdAt);

  return rows.map(({ entry, peringkatLabel }) => ({
    id: entry.id,
    jenisProgram: entry.jenisProgram,
    namaPs: entry.namaPs,
    peringkatId: entry.peringkatId,
    peringkatLabel,
    skNomor: entry.skNomor,
    skTanggal: entry.skTanggal,
    tanggalKadaluarsa: entry.tanggalKadaluarsa,
    isSelf: entry.isSelf,
    jumlahMahasiswaTs: entry.jumlahMahasiswaTs,
    status: entry.status,
    rowVersion: entry.rowVersion,
    returnNote: entry.returnNote,
  }));
}
