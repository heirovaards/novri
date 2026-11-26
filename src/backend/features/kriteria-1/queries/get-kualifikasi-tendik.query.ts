import { and, eq, isNull } from 'drizzle-orm';
import type { EntryStatus } from '@shared/types/entry-status.type';
import type { FileRef } from '@shared/types/file-ref.type';
import { requireCapability } from '../../../auth/require-capability';
import { db } from '../../../db/client';
import { evidenceLinkTable } from '../../../db/tables/evidence-link.table';
import { fileTable } from '../../../db/tables/file.table';
import { tendikKualifikasiTable } from '../../../db/tables/tendik-kualifikasi.table';
import { getCurrentProdiId } from '../../../shared/get-current-prodi-id';

export type KualifikasiTendikDetail = {
  id: string;
  jenisId: string;
  nS3: number | null;
  nS2: number | null;
  nS1: number | null;
  nD4: number | null;
  nD3: number | null;
  nD2: number | null;
  nD1: number | null;
  nSma: number | null;
  unitKerja: string | null;
  status: EntryStatus;
  rowVersion: number;
  returnNote: string | null;
  bukti: FileRef[];
};

/**
 * One row of Tabel 1.A.5 for its form, or `null` when the id is unknown, belongs to another
 * prodi or has been deleted.
 */
export async function getKualifikasiTendikQuery(id: string): Promise<KualifikasiTendikDetail | null> {
  await requireCapability('entries.manage_all');
  const prodiId = await getCurrentProdiId();

  const [row] = await db
    .select()
    .from(tendikKualifikasiTable)
    .where(and(eq(tendikKualifikasiTable.id, id), eq(tendikKualifikasiTable.prodiId, prodiId), isNull(tendikKualifikasiTable.deletedAt)))
    .limit(1);
  if (!row) return null;

  const links = await db
    .select({ id: fileTable.id, name: fileTable.originalName, size: fileTable.sizeBytes, mime: fileTable.mime })
    .from(evidenceLinkTable)
    .innerJoin(fileTable, eq(fileTable.id, evidenceLinkTable.fileId))
    .where(and(eq(evidenceLinkTable.entityType, 'tendik_kualifikasi'), eq(evidenceLinkTable.entityId, id), eq(evidenceLinkTable.slot, 'bukti')));

  return {
    id: row.id,
    jenisId: row.jenisId,
    nS3: row.nS3,
    nS2: row.nS2,
    nS1: row.nS1,
    nD4: row.nD4,
    nD3: row.nD3,
    nD2: row.nD2,
    nD1: row.nD1,
    nSma: row.nSma,
    unitKerja: row.unitKerja,
    status: row.status,
    rowVersion: row.rowVersion,
    returnNote: row.returnNote,
    bukti: links,
  };
}
