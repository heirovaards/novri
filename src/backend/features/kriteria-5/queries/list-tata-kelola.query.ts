import { and, asc, eq, inArray, isNull } from 'drizzle-orm';
import type { EntryStatus } from '@shared/types/entry-status.type';
import { requireCapability } from '../../../auth/require-capability';
import { db } from '../../../db/client';
import { evidenceLinkTable } from '../../../db/tables/evidence-link.table';
import { refOptionTable } from '../../../db/tables/ref-option.table';
import { tataKelolaTable } from '../../../db/tables/tata-kelola.table';
import { getCurrentProdiId } from '../../../shared/get-current-prodi-id';
import { getActivePeriodQuery } from '../../period/queries/get-active-period.query';

export type TataKelolaRow = {
  id: string;
  jenisId: string | null;
  jenisCustom: string | null;
  jenisLabel: string;
  namaSistem: string | null;
  akses: 'lokal' | 'internet' | null;
  unitPengelola: string | null;
  evidenceCount: number;
  status: EntryStatus;
  rowVersion: number;
  returnNote: string | null;
};

/**
 * Every live Tabel 5.1 Sistem Tata Kelola row of the active period, for the work screen's list.
 * Order per PRD §8.32: reference-list order of Jenis (`ref_option.sort`), then Nama Sistem A–Z —
 * several rows may share one Jenis, unlike `rekognisi`'s own equivalent ordering (no `unique
 * -keys.ts` entry for `tata_kelola` either, so no tiebreak beyond Nama Sistem is needed).
 */
export async function listTataKelolaQuery(): Promise<TataKelolaRow[]> {
  await requireCapability('entries.manage_all');
  const period = await getActivePeriodQuery();
  if (!period) return [];

  const prodiId = await getCurrentProdiId();

  const records = await db
    .select({
      id: tataKelolaTable.id,
      status: tataKelolaTable.status,
      rowVersion: tataKelolaTable.rowVersion,
      jenisId: tataKelolaTable.jenisId,
      jenisCustom: tataKelolaTable.jenisCustom,
      namaSistem: tataKelolaTable.namaSistem,
      akses: tataKelolaTable.akses,
      unitPengelola: tataKelolaTable.unitPengelola,
      returnNote: tataKelolaTable.returnNote,
      refLabel: refOptionTable.label,
    })
    .from(tataKelolaTable)
    .leftJoin(refOptionTable, eq(refOptionTable.id, tataKelolaTable.jenisId))
    .where(and(eq(tataKelolaTable.prodiId, prodiId), eq(tataKelolaTable.periodId, period.id), isNull(tataKelolaTable.deletedAt)))
    .orderBy(asc(refOptionTable.sort), asc(tataKelolaTable.namaSistem));

  const ids = records.map((record) => record.id);
  const evidence = ids.length === 0 ? [] : await db.select({ entityId: evidenceLinkTable.entityId }).from(evidenceLinkTable).where(and(eq(evidenceLinkTable.entityType, 'tata_kelola'), inArray(evidenceLinkTable.entityId, ids)));

  const evidenceCountByEntry = new Map<string, number>();
  for (const link of evidence) evidenceCountByEntry.set(link.entityId, (evidenceCountByEntry.get(link.entityId) ?? 0) + 1);

  return records.map((record) => ({
    id: record.id,
    jenisId: record.jenisId,
    jenisCustom: record.jenisCustom,
    jenisLabel: record.refLabel ?? record.jenisCustom ?? '—',
    namaSistem: record.namaSistem,
    akses: record.akses,
    unitPengelola: record.unitPengelola,
    evidenceCount: evidenceCountByEntry.get(record.id) ?? 0,
    status: record.status,
    rowVersion: record.rowVersion,
    returnNote: record.returnNote,
  }));
}
