import { and, eq, isNull } from 'drizzle-orm';
import type { EntryStatus } from '@shared/types/entry-status.type';
import type { FileRef } from '@shared/types/file-ref.type';
import { requireCapability } from '../../../auth/require-capability';
import { db } from '../../../db/client';
import { visiMisiTable } from '../../../db/tables/visi-misi.table';
import { listEntryEvidenceQuery } from '../../evidence/queries/list-entry-evidence.query';
import { getCurrentProdiId } from '../../../shared/get-current-prodi-id';
import { getActivePeriodQuery } from '../../period/queries/get-active-period.query';

export type VisiMisiDetail = {
  id: string;
  visiPt: string | null;
  visiUpps: string | null;
  visiKeilmuanPs: string | null;
  misiPt: string | null;
  misiUpps: string | null;
  buktiFiles: FileRef[];
  status: EntryStatus;
  rowVersion: number;
  returnNote: string | null;
};

/** The active period's Visi Misi row (PRD §8.34), or `null` when there is no period or no row yet. */
export async function getVisiMisiQuery(): Promise<VisiMisiDetail | null> {
  await requireCapability('entries.manage_all');
  const period = await getActivePeriodQuery();
  if (!period) return null;

  const prodiId = await getCurrentProdiId();

  const [row] = await db
    .select()
    .from(visiMisiTable)
    .where(and(eq(visiMisiTable.prodiId, prodiId), eq(visiMisiTable.periodId, period.id), isNull(visiMisiTable.deletedAt)))
    .limit(1);
  if (!row) return null;

  const evidenceFiles = await listEntryEvidenceQuery('visi_misi', row.id);

  return {
    id: row.id,
    visiPt: row.visiPt,
    visiUpps: row.visiUpps,
    visiKeilmuanPs: row.visiKeilmuanPs,
    misiPt: row.misiPt,
    misiUpps: row.misiUpps,
    buktiFiles: evidenceFiles.filter((file) => file.slot === 'bukti').map(({ id, name, size, mime }) => ({ id, name, size, mime })),
    status: row.status,
    rowVersion: row.rowVersion,
    returnNote: row.returnNote,
  };
}
