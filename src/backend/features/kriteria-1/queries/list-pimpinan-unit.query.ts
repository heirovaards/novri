import { and, asc, eq, isNull } from 'drizzle-orm';
import type { EntryStatus } from '@shared/types/entry-status.type';
import { requireCapability } from '../../../auth/require-capability';
import { loadEntryEvidenceMap } from '../../../lkps/compilers/helpers/load-entry-evidence-map';
import { db } from '../../../db/client';
import { pimpinanUnitTable } from '../../../db/tables/pimpinan-unit.table';
import { getCurrentProdiId } from '../../../shared/get-current-prodi-id';
import { getActivePeriodQuery } from '../../period/queries/get-active-period.query';

export type PimpinanUnitRow = {
  id: string;
  unitKerja: string | null;
  namaKetua: string | null;
  periodeJabatan: string | null;
  pendidikanTerakhir: string | null;
  jabatanFungsional: string | null;
  status: EntryStatus;
  rowVersion: number;
  returnNote: string | null;
  /** The "Lampiran internal" slot's file count (PRD §8.5: optional, never exported). */
  buktiCount: number;
};

/**
 * Every live row of Tabel 1.A.1 Pimpinan dan Tupoksi UPPS dan PS in the active period, for
 * `PimpinanUnitPanel`. Ordered by creation (PRD §8.5).
 */
export async function listPimpinanUnitQuery(): Promise<PimpinanUnitRow[]> {
  await requireCapability('entries.manage_all');
  const period = await getActivePeriodQuery();
  if (!period) return [];

  const prodiId = await getCurrentProdiId();

  const rows = await db
    .select()
    .from(pimpinanUnitTable)
    .where(and(eq(pimpinanUnitTable.prodiId, prodiId), eq(pimpinanUnitTable.periodId, period.id), isNull(pimpinanUnitTable.deletedAt)))
    .orderBy(asc(pimpinanUnitTable.createdAt));

  const evidenceMap = await loadEntryEvidenceMap(
    db,
    'pimpinan_unit',
    rows.map((row) => row.id),
  );

  return rows.map((row) => ({
    id: row.id,
    unitKerja: row.unitKerja,
    namaKetua: row.namaKetua,
    periodeJabatan: row.periodeJabatan,
    pendidikanTerakhir: row.pendidikanTerakhir,
    jabatanFungsional: row.jabatanFungsional,
    status: row.status,
    rowVersion: row.rowVersion,
    returnNote: row.returnNote,
    buktiCount: evidenceMap.get(row.id)?.bukti?.length ?? 0,
  }));
}
