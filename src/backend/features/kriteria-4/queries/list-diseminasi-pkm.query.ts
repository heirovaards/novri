import { and, asc, eq, inArray, isNull } from 'drizzle-orm';
import type { EntryStatus } from '@shared/types/entry-status.type';
import type { ResolvedYear } from '@shared/types/period.type';
import { requireCapability } from '../../../auth/require-capability';
import { buildOwnershipFilter } from '../../../lkps/workflow/build-ownership-filter';
import { getEntityConfig } from '../../../lkps/workflow/get-entity-config';
import { loadEntryEvidenceMap } from '../../../lkps/compilers/helpers/load-entry-evidence-map';
import { db } from '../../../db/client';
import { academicYearTable } from '../../../db/tables/academic-year.table';
import { diseminasiTable } from '../../../db/tables/diseminasi.table';
import { dosenTable } from '../../../db/tables/dosen.table';
import { tridharmaTable } from '../../../db/tables/tridharma.table';
import { getCurrentProdiId } from '../../../shared/get-current-prodi-id';
import { getActivePeriodQuery } from '../../period/queries/get-active-period.query';

export type DiseminasiPkmRow = {
  id: string;
  tridharmaId: string;
  pkmJudul: string | null;
  /** The linked PkM's current Ketua — always in sync with `ownerDosenId` (PRD §8.30). */
  dosenNama: string;
  lingkup: 'L' | 'N' | 'I' | null;
  academicYearId: string;
  /** `label` + `startYear` only — just enough for `TsChip`. */
  year: Pick<ResolvedYear, 'label' | 'startYear'>;
  bentuk: string | null;
  status: EntryStatus;
  rowVersion: number;
  returnNote: string | null;
  /** The "Link Bukti" slot's file count (PRD §8.30: required, so a verified row always has at least one). */
  buktiCount: number;
};

/**
 * Every live row of Tabel 4.C.2 Diseminasi Hasil PkM in the active period's TS-2..TS years, for
 * `DiseminasiPkmPanel`.
 *
 * Gated on `entries.manage_own`, then narrowed by `buildOwnershipFilter`: a DTPR sees only rows
 * they own — which, for `diseminasi`, means only Diseminasi for PkM they currently lead
 * (`ownerDosenId` always mirrors the linked PkM's own Ketua, kept in sync by `updatePkmAction`'s
 * cascade), the same real `ownerMode: 'dosen'` case `listPengembanganDtprQuery` exists for.
 *
 * Ordered per PRD §8.30: Nama DTPR A–Z, then Judul, then Tahun Akademik.
 */
export async function listDiseminasiPkmQuery(): Promise<DiseminasiPkmRow[]> {
  const user = await requireCapability('entries.manage_own');
  const period = await getActivePeriodQuery();
  if (!period) return [];

  const prodiId = await getCurrentProdiId();
  const ownershipFilter = buildOwnershipFilter(user, getEntityConfig('diseminasi'));

  const years = [period.ts2, period.ts1, period.ts];
  const yearIds = years.map((year) => year.id);
  const yearByIds = new Map(years.map((year) => [year.id, year]));

  const conditions = [eq(diseminasiTable.prodiId, prodiId), inArray(diseminasiTable.academicYearId, yearIds), isNull(diseminasiTable.deletedAt)];
  if (ownershipFilter) conditions.push(ownershipFilter);

  const rows = await db
    .select({ entry: diseminasiTable, pkmJudul: tridharmaTable.judul, dosenNama: dosenTable.nama })
    .from(diseminasiTable)
    .innerJoin(tridharmaTable, eq(tridharmaTable.id, diseminasiTable.tridharmaId))
    .innerJoin(dosenTable, eq(dosenTable.id, diseminasiTable.ownerDosenId))
    // `academicYearId` is a UUID, not chronological on its own — join the year row's `startYear`
    // so "then Tahun Akademik" actually sorts TS-2 before TS-1 before TS.
    .innerJoin(academicYearTable, eq(academicYearTable.id, diseminasiTable.academicYearId))
    .where(and(...conditions))
    .orderBy(asc(dosenTable.nama), asc(tridharmaTable.judul), asc(academicYearTable.startYear));

  const evidenceMap = await loadEntryEvidenceMap(
    db,
    'diseminasi',
    rows.map(({ entry }) => entry.id),
  );

  return rows.map(({ entry, pkmJudul, dosenNama }) => ({
    id: entry.id,
    tridharmaId: entry.tridharmaId,
    pkmJudul,
    dosenNama,
    lingkup: entry.lingkup,
    academicYearId: entry.academicYearId,
    // Always present: the row only reached here by matching `inArray(academicYearId, yearIds)` above.
    year: yearByIds.get(entry.academicYearId) ?? period.ts,
    bentuk: entry.bentuk,
    status: entry.status,
    rowVersion: entry.rowVersion,
    returnNote: entry.returnNote,
    buktiCount: evidenceMap.get(entry.id)?.bukti?.length ?? 0,
  }));
}
