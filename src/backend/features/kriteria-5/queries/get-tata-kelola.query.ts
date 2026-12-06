import { and, eq, isNull } from 'drizzle-orm';
import type { EntryStatus } from '@shared/types/entry-status.type';
import type { FileRef } from '@shared/types/file-ref.type';
import { requireCapability } from '../../../auth/require-capability';
import { db } from '../../../db/client';
import { tataKelolaTable } from '../../../db/tables/tata-kelola.table';
import { listEntryEvidenceQuery } from '../../evidence/queries/list-entry-evidence.query';
import { getCurrentProdiId } from '../../../shared/get-current-prodi-id';

export type TataKelolaDetail = {
  id: string;
  jenisId: string | null;
  jenisCustom: string | null;
  namaSistem: string | null;
  akses: 'lokal' | 'internet' | null;
  unitPengelola: string | null;
  buktiFiles: FileRef[];
  status: EntryStatus;
  rowVersion: number;
  returnNote: string | null;
};

/** One Tabel 5.1 Sistem Tata Kelola row for its form, or `null` when unknown, foreign or deleted. */
export async function getTataKelolaQuery(id: string): Promise<TataKelolaDetail | null> {
  await requireCapability('entries.manage_all');
  const prodiId = await getCurrentProdiId();

  const [row] = await db
    .select()
    .from(tataKelolaTable)
    .where(and(eq(tataKelolaTable.id, id), eq(tataKelolaTable.prodiId, prodiId), isNull(tataKelolaTable.deletedAt)))
    .limit(1);
  if (!row) return null;

  const evidenceFiles = await listEntryEvidenceQuery('tata_kelola', id);

  return {
    id: row.id,
    jenisId: row.jenisId,
    jenisCustom: row.jenisCustom,
    namaSistem: row.namaSistem,
    akses: row.akses,
    unitPengelola: row.unitPengelola,
    buktiFiles: evidenceFiles.filter((file) => file.slot === 'bukti').map(({ id, name, size, mime }) => ({ id, name, size, mime })),
    status: row.status,
    rowVersion: row.rowVersion,
    returnNote: row.returnNote,
  };
}
