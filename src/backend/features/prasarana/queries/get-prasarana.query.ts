import { and, eq, isNull } from 'drizzle-orm';
import type { EntryStatus } from '@shared/types/entry-status.type';
import type { FileRef } from '@shared/types/file-ref.type';
import { requireCapability } from '../../../auth/require-capability';
import { db } from '../../../db/client';
import { prasaranaTable } from '../../../db/tables/prasarana.table';
import { listEntryEvidenceQuery } from '../../evidence/queries/list-entry-evidence.query';
import { getCurrentProdiId } from '../../../shared/get-current-prodi-id';

export type PrasaranaDetail = {
  id: string;
  nama: string;
  dayaTampung: number | null;
  luasM2: number | null;
  kepemilikan: 'M' | 'W' | null;
  lisensi: 'L' | 'P' | 'T' | null;
  perangkat: string | null;
  usePenelitian: boolean;
  usePkm: boolean;
  usePendidikan: boolean;
  buktiFiles: FileRef[];
  status: EntryStatus;
  rowVersion: number;
  returnNote: string | null;
};

/**
 * One Prasarana row for its form, or `null` when the id is unknown, belongs to another prodi, or
 * has been deleted. Shared verbatim by the 3.A.1/4.A.1/5.2 work screens — editing from any of the
 * three opens the same row.
 */
export async function getPrasaranaQuery(id: string): Promise<PrasaranaDetail | null> {
  await requireCapability('entries.manage_all');
  const prodiId = await getCurrentProdiId();

  const [row] = await db
    .select()
    .from(prasaranaTable)
    .where(and(eq(prasaranaTable.id, id), eq(prasaranaTable.prodiId, prodiId), isNull(prasaranaTable.deletedAt)))
    .limit(1);
  if (!row) return null;

  const evidenceFiles = await listEntryEvidenceQuery('prasarana', id);

  return {
    id: row.id,
    nama: row.nama ?? '',
    dayaTampung: row.dayaTampung,
    luasM2: row.luasM2 === null ? null : Number(row.luasM2),
    kepemilikan: row.kepemilikan,
    lisensi: row.lisensi,
    perangkat: row.perangkat,
    usePenelitian: row.usePenelitian,
    usePkm: row.usePkm,
    usePendidikan: row.usePendidikan,
    buktiFiles: evidenceFiles.filter((file) => file.slot === 'bukti').map(({ id, name, size, mime }) => ({ id, name, size, mime })),
    status: row.status,
    rowVersion: row.rowVersion,
    returnNote: row.returnNote,
  };
}
