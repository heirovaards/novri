import { and, asc, eq, isNull } from 'drizzle-orm';
import type { EntryStatus } from '@shared/types/entry-status.type';
import { requireCapability } from '../../../auth/require-capability';
import { computeEwmpTotal } from '../../../lkps/compilers/helpers/compute-ewmp-total';
import { loadEntryEvidenceMap } from '../../../lkps/compilers/helpers/load-entry-evidence-map';
import { db } from '../../../db/client';
import { dosenTable } from '../../../db/tables/dosen.table';
import { ewmpTable } from '../../../db/tables/ewmp.table';
import { getCurrentProdiId } from '../../../shared/get-current-prodi-id';
import { getActivePeriodQuery } from '../../period/queries/get-active-period.query';

export type EwmpRow = {
  id: string;
  dosenId: string;
  dosenNama: string;
  sksPsSendiri: number | null;
  sksPsLainPtSendiri: number | null;
  sksPtLain: number | null;
  sksPenelitian: number | null;
  sksPkm: number | null;
  sksManPtSendiri: number | null;
  sksManPtLain: number | null;
  totalSks: number | null;
  status: EntryStatus;
  rowVersion: number;
  returnNote: string | null;
  /** The "Lampiran internal" slot's file count (PRD §8.8: optional, never exported). */
  buktiCount: number;
};

/**
 * Every live row of Tabel 1.A.4 EWMP in the active period's TS year, for `EwmpPanel`.
 * Ordered by Nama DTPR A–Z (PRD §8.8).
 */
export async function listEwmpQuery(): Promise<EwmpRow[]> {
  await requireCapability('entries.manage_all');
  const period = await getActivePeriodQuery();
  if (!period) return [];

  const prodiId = await getCurrentProdiId();

  const rows = await db
    .select({ entry: ewmpTable, dosenNama: dosenTable.nama })
    .from(ewmpTable)
    .innerJoin(dosenTable, eq(dosenTable.id, ewmpTable.dosenId))
    .where(and(eq(ewmpTable.prodiId, prodiId), eq(ewmpTable.academicYearId, period.ts.id), isNull(ewmpTable.deletedAt)))
    .orderBy(asc(dosenTable.nama));

  const evidenceMap = await loadEntryEvidenceMap(
    db,
    'ewmp',
    rows.map(({ entry }) => entry.id),
  );

  const toNumber = (value: string | null): number | null => (value === null ? null : Number(value));

  return rows.map(({ entry, dosenNama }) => ({
    id: entry.id,
    dosenId: entry.dosenId,
    dosenNama,
    sksPsSendiri: toNumber(entry.sksPsSendiri),
    sksPsLainPtSendiri: toNumber(entry.sksPsLainPtSendiri),
    sksPtLain: toNumber(entry.sksPtLain),
    sksPenelitian: toNumber(entry.sksPenelitian),
    sksPkm: toNumber(entry.sksPkm),
    sksManPtSendiri: toNumber(entry.sksManPtSendiri),
    sksManPtLain: toNumber(entry.sksManPtLain),
    totalSks: computeEwmpTotal(entry),
    status: entry.status,
    rowVersion: entry.rowVersion,
    returnNote: entry.returnNote,
    buktiCount: evidenceMap.get(entry.id)?.bukti?.length ?? 0,
  }));
}
