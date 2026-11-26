import { and, asc, eq, isNull } from 'drizzle-orm';
import type { EntryStatus } from '@shared/types/entry-status.type';
import { requireCapability } from '../../../auth/require-capability';
import { buildOwnershipFilter } from '../../../lkps/workflow/build-ownership-filter';
import { getEntityConfig } from '../../../lkps/workflow/get-entity-config';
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
 * for `KualifikasiTendikPanel`.
 *
 * `tendik_kualifikasi` is `ownerMode: 'prodi'`, so `buildOwnershipFilter` always answers
 * `undefined` for a caller who holds `entries.manage_all` (the only capability that reaches this
 * table — a DTPR's `entries.manage_own` can never own a prodi-owned row) and would answer "match
 * nothing" for anyone else; included anyway, matching the standard recipe, as defense in depth
 * rather than a case this table can actually hit today.
 *
 * Ordered by `ref_option.sort` (Pustakawan, Laboran/Teknisi, Administrasi, Lainnya — PRD §8.9):
 * the list shows the instrument's own row order rather than creation order, since V-22 already
 * guarantees at most one row per jenis for the year, so there is nothing to tie-break.
 */
export async function listKualifikasiTendikQuery(): Promise<KualifikasiTendikRow[]> {
  const user = await requireCapability('entries.manage_all');
  const period = await getActivePeriodQuery();
  if (!period) return [];

  const prodiId = await getCurrentProdiId();
  const ownershipFilter = buildOwnershipFilter(user, getEntityConfig('tendik_kualifikasi'));

  const conditions = [eq(tendikKualifikasiTable.prodiId, prodiId), eq(tendikKualifikasiTable.academicYearId, period.ts.id), isNull(tendikKualifikasiTable.deletedAt)];
  if (ownershipFilter) conditions.push(ownershipFilter);

  const rows = await db
    .select({ entry: tendikKualifikasiTable, jenisLabel: refOptionTable.label })
    .from(tendikKualifikasiTable)
    .leftJoin(refOptionTable, eq(refOptionTable.id, tendikKualifikasiTable.jenisId))
    .where(and(...conditions))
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
