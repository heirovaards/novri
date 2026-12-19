import { and, asc, eq, isNull } from 'drizzle-orm';
import type { EntryStatus } from '@shared/types/entry-status.type';
import { requireCapability } from '../../../auth/require-capability';
import { loadEntryEvidenceMap } from '../../../lkps/compilers/helpers/load-entry-evidence-map';
import { db } from '../../../db/client';
import { refOptionTable } from '../../../db/tables/ref-option.table';
import { tendikKualifikasiTable } from '../../../db/tables/tendik-kualifikasi.table';
import { getCurrentProdiId } from '../../../shared/get-current-prodi-id';
import { getActivePeriodQuery } from '../../period/queries/get-active-period.query';

export type KualifikasiTendikRow = {
  id: string;
  jenisId: string;
  jenisLabel: string | null;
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
  /** The "Lampiran internal" slot's file count (PRD §8.9: optional, never exported). */
  buktiCount: number;
};

/**
 * Every live row of Tabel 1.A.5 Kualifikasi Tenaga Kependidikan in the active period's TS year,
 * for `KualifikasiTendikPanel`. Ordered by `ref_option.sort` (PRD §8.9).
 */
export async function listKualifikasiTendikQuery(): Promise<KualifikasiTendikRow[]> {
  await requireCapability('entries.manage_all');
  const period = await getActivePeriodQuery();
  if (!period) return [];

  const prodiId = await getCurrentProdiId();

  const rows = await db
    .select({ entry: tendikKualifikasiTable, jenisLabel: refOptionTable.label })
    .from(tendikKualifikasiTable)
    .leftJoin(refOptionTable, eq(refOptionTable.id, tendikKualifikasiTable.jenisId))
    .where(and(eq(tendikKualifikasiTable.prodiId, prodiId), eq(tendikKualifikasiTable.academicYearId, period.ts.id), isNull(tendikKualifikasiTable.deletedAt)))
    .orderBy(asc(refOptionTable.sort));

  const evidenceMap = await loadEntryEvidenceMap(
    db,
    'tendik_kualifikasi',
    rows.map(({ entry }) => entry.id),
  );

  return rows.map(({ entry, jenisLabel }) => ({
    id: entry.id,
    jenisId: entry.jenisId,
    jenisLabel,
    nS3: entry.nS3,
    nS2: entry.nS2,
    nS1: entry.nS1,
    nD4: entry.nD4,
    nD3: entry.nD3,
    nD2: entry.nD2,
    nD1: entry.nD1,
    nSma: entry.nSma,
    unitKerja: entry.unitKerja,
    status: entry.status,
    rowVersion: entry.rowVersion,
    returnNote: entry.returnNote,
    buktiCount: evidenceMap.get(entry.id)?.bukti?.length ?? 0,
  }));
}
