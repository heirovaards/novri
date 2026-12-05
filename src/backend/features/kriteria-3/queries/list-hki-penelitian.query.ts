import { and, asc, eq, isNull } from 'drizzle-orm';
import type { EntryStatus } from '@shared/types/entry-status.type';
import { requireCapability } from '../../../auth/require-capability';
import { buildOwnershipFilter } from '../../../lkps/workflow/build-ownership-filter';
import { getEntityConfig } from '../../../lkps/workflow/get-entity-config';
import { buildYearRank } from '../../../lkps/compilers/helpers/build-year-rank';
import { loadEntryEvidenceMap } from '../../../lkps/compilers/helpers/load-entry-evidence-map';
import { db } from '../../../db/client';
import { dosenTable } from '../../../db/tables/dosen.table';
import { hkiTable } from '../../../db/tables/hki.table';
import { refOptionTable } from '../../../db/tables/ref-option.table';
import { tridharmaTable } from '../../../db/tables/tridharma.table';
import { getCurrentProdiId } from '../../../shared/get-current-prodi-id';
import { getActivePeriodQuery } from '../../period/queries/get-active-period.query';

export type HkiPenelitianRow = {
  id: string;
  dosenId: string;
  dosenNama: string;
  judul: string | null;
  jenisId: string | null;
  jenisLabel: string | null;
  academicYearId: string | null;
  tridharmaId: string | null;
  tridharmaJudul: string | null;
  status: EntryStatus;
  rowVersion: number;
  returnNote: string | null;
  buktiCount: number;
};

/**
 * Every live row of Tabel 3.C.3 Perolehan HKI (`kind: 'penelitian'`) in the active period, for
 * `HkiPenelitianPanel`. `hki.kind` splits 3.C.3 Penelitian from 4.C.3 PkM (Phase 13), the same
 * narrowing `compileHkiTable` already applies for the official table.
 *
 * Gated on `entries.manage_own`, then narrowed by `buildOwnershipFilter`, the same reasoning
 * `listPublikasiQuery` documents. Ordered by Tahun, then Judul (PRD §8.26).
 */
export async function listHkiPenelitianQuery(): Promise<HkiPenelitianRow[]> {
  const user = await requireCapability('entries.manage_own');
  const period = await getActivePeriodQuery();
  if (!period) return [];

  const prodiId = await getCurrentProdiId();
  const ownershipFilter = buildOwnershipFilter(user, getEntityConfig('hki'));

  const conditions = [eq(hkiTable.prodiId, prodiId), eq(hkiTable.kind, 'penelitian'), isNull(hkiTable.deletedAt)];
  if (ownershipFilter) conditions.push(ownershipFilter);

  const rows = await db
    .select({ entry: hkiTable, dosenNama: dosenTable.nama, jenisLabel: refOptionTable.label, tridharmaJudul: tridharmaTable.judul })
    .from(hkiTable)
    .innerJoin(dosenTable, eq(dosenTable.id, hkiTable.dosenId))
    .leftJoin(refOptionTable, eq(refOptionTable.id, hkiTable.jenisId))
    .leftJoin(tridharmaTable, eq(tridharmaTable.id, hkiTable.tridharmaId))
    .where(and(...conditions))
    .orderBy(buildYearRank(hkiTable.academicYearId, period), asc(hkiTable.judul));

  const evidenceMap = await loadEntryEvidenceMap(
    db,
    'hki',
    rows.map(({ entry }) => entry.id),
  );

  return rows.map(({ entry, dosenNama, jenisLabel, tridharmaJudul }) => ({
    id: entry.id,
    dosenId: entry.dosenId,
    dosenNama,
    judul: entry.judul,
    jenisId: entry.jenisId,
    jenisLabel,
    academicYearId: entry.academicYearId,
    tridharmaId: entry.tridharmaId,
    tridharmaJudul,
    status: entry.status,
    rowVersion: entry.rowVersion,
    returnNote: entry.returnNote,
    buktiCount: evidenceMap.get(entry.id)?.bukti?.length ?? 0,
  }));
}
