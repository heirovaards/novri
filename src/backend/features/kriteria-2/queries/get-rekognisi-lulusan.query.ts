import { and, eq, isNull } from 'drizzle-orm';
import type { EntryStatus } from '@shared/types/entry-status.type';
import type { FileRef } from '@shared/types/file-ref.type';
import { requireCapability } from '../../../auth/require-capability';
import { db } from '../../../db/client';
import { rekognisiTable } from '../../../db/tables/rekognisi.table';
import { rekognisiTahunTable } from '../../../db/tables/rekognisi-tahun.table';
import { listEntryEvidenceQuery } from '../../evidence/queries/list-entry-evidence.query';
import { getCurrentProdiId } from '../../../shared/get-current-prodi-id';

export type RekognisiLulusanDetail = {
  id: string;
  sumberId: string | null;
  sumberCustom: string | null;
  jenisPengakuan: string | null;
  /** Keyed by `academic_year_id`, matching `yearValuesSchema`; only years with a stored amount appear. */
  years: Record<string, number | null>;
  buktiFiles: FileRef[];
  status: EntryStatus;
  rowVersion: number;
  returnNote: string | null;
};

/**
 * One row of Tabel 2.D Rekognisi dan Apresiasi Kompetensi Lulusan for its form, or `null` when
 * the id is unknown, belongs to another prodi, or has been deleted.
 */
export async function getRekognisiLulusanQuery(id: string): Promise<RekognisiLulusanDetail | null> {
  await requireCapability('entries.manage_all');
  const prodiId = await getCurrentProdiId();

  const [row] = await db
    .select()
    .from(rekognisiTable)
    .where(and(eq(rekognisiTable.id, id), eq(rekognisiTable.prodiId, prodiId), isNull(rekognisiTable.deletedAt)))
    .limit(1);
  if (!row) return null;

  const [years, evidenceFiles] = await Promise.all([
    db.select({ academicYearId: rekognisiTahunTable.academicYearId, jumlah: rekognisiTahunTable.jumlah }).from(rekognisiTahunTable).where(eq(rekognisiTahunTable.rekognisiId, id)),
    listEntryEvidenceQuery('rekognisi', id),
  ]);

  const yearMap: Record<string, number | null> = {};
  for (const year of years) yearMap[year.academicYearId] = year.jumlah;

  return {
    id: row.id,
    sumberId: row.sumberId,
    sumberCustom: row.sumberCustom,
    jenisPengakuan: row.jenisPengakuan,
    years: yearMap,
    buktiFiles: evidenceFiles.filter((file) => file.slot === 'bukti').map(({ id, name, size, mime }) => ({ id, name, size, mime })),
    status: row.status,
    rowVersion: row.rowVersion,
    returnNote: row.returnNote,
  };
}
