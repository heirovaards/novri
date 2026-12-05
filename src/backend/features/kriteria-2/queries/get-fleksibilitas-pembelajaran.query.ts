import { and, eq, isNull } from 'drizzle-orm';
import type { EntryStatus } from '@shared/types/entry-status.type';
import type { FileRef } from '@shared/types/file-ref.type';
import { requireCapability } from '../../../auth/require-capability';
import { db } from '../../../db/client';
import { fleksibilitasTable } from '../../../db/tables/fleksibilitas.table';
import { fleksibilitasTahunTable } from '../../../db/tables/fleksibilitas-tahun.table';
import { listEntryEvidenceQuery } from '../../evidence/queries/list-entry-evidence.query';
import { getCurrentProdiId } from '../../../shared/get-current-prodi-id';

export type FleksibilitasPembelajaranDetail = {
  id: string;
  bentukId: string | null;
  labelCustom: string | null;
  /** Keyed by `academic_year_id`, matching `yearValuesSchema`; only years with a stored amount appear. */
  years: Record<string, number | null>;
  buktiFiles: FileRef[];
  status: EntryStatus;
  rowVersion: number;
  returnNote: string | null;
};

/**
 * One row of Tabel 2.C Fleksibilitas Dalam Proses Pembelajaran for its form, or `null` when the
 * id is unknown, belongs to another prodi, or has been deleted.
 */
export async function getFleksibilitasPembelajaranQuery(id: string): Promise<FleksibilitasPembelajaranDetail | null> {
  await requireCapability('entries.manage_all');
  const prodiId = await getCurrentProdiId();

  const [row] = await db
    .select()
    .from(fleksibilitasTable)
    .where(and(eq(fleksibilitasTable.id, id), eq(fleksibilitasTable.prodiId, prodiId), isNull(fleksibilitasTable.deletedAt)))
    .limit(1);
  if (!row) return null;

  const [years, evidenceFiles] = await Promise.all([
    db.select({ academicYearId: fleksibilitasTahunTable.academicYearId, jumlah: fleksibilitasTahunTable.jumlah }).from(fleksibilitasTahunTable).where(eq(fleksibilitasTahunTable.fleksibilitasId, id)),
    listEntryEvidenceQuery('fleksibilitas', id),
  ]);

  const yearMap: Record<string, number | null> = {};
  for (const year of years) yearMap[year.academicYearId] = year.jumlah;

  return {
    id: row.id,
    bentukId: row.bentukId,
    labelCustom: row.labelCustom,
    years: yearMap,
    buktiFiles: evidenceFiles.filter((file) => file.slot === 'bukti').map(({ id, name, size, mime }) => ({ id, name, size, mime })),
    status: row.status,
    rowVersion: row.rowVersion,
    returnNote: row.returnNote,
  };
}
