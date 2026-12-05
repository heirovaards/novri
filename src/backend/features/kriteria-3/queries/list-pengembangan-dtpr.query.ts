import { and, asc, eq, inArray, isNull } from 'drizzle-orm';
import type { EntryStatus } from '@shared/types/entry-status.type';
import type { ResolvedYear } from '@shared/types/period.type';
import { requireCapability } from '../../../auth/require-capability';
import { buildOwnershipFilter } from '../../../lkps/workflow/build-ownership-filter';
import { getEntityConfig } from '../../../lkps/workflow/get-entity-config';
import { loadEntryEvidenceMap } from '../../../lkps/compilers/helpers/load-entry-evidence-map';
import { db } from '../../../db/client';
import { academicYearTable } from '../../../db/tables/academic-year.table';
import { dosenTable } from '../../../db/tables/dosen.table';
import { pengembanganDtprTable } from '../../../db/tables/pengembangan-dtpr.table';
import { refOptionTable } from '../../../db/tables/ref-option.table';
import { getCurrentProdiId } from '../../../shared/get-current-prodi-id';
import { getActivePeriodQuery } from '../../period/queries/get-active-period.query';

export type PengembanganDtprRow = {
  id: string;
  dosenId: string;
  dosenNama: string;
  jenisId: string | null;
  jenisLabel: string | null;
  academicYearId: string;
  /** `label` + `startYear` only — just enough for `TsChip`. */
  year: Pick<ResolvedYear, 'label' | 'startYear'>;
  keterangan: string | null;
  status: EntryStatus;
  rowVersion: number;
  returnNote: string | null;
  /** The "Link Bukti" slot's file count (PRD §8.23: required, so a verified row always has at least one). */
  buktiCount: number;
};

/**
 * Every live row of Tabel 3.A.3 Pengembangan DTPR in the active period's TS-2..TS years, for
 * `PengembanganDtprPanel`.
 *
 * Gated on `entries.manage_own`, then narrowed by `buildOwnershipFilter`: a DTPR sees only their
 * own rows, since `pengembangan_dtpr.ownerMode` is `'dosen'` — the same real case
 * `listEwmpQuery` exists for, except here `academicYearId` ranges over three years rather than
 * being fixed to TS (`yearRange: 'ts2_ts'`), so a DTPR may hold several rows across different
 * years and Jenis (unlike EWMP's one-per-year cap).
 *
 * Ordered by Nama DTPR A–Z then Tahun Akademik (PRD §8 list-columns order: "Nama DTPR · Jenis
 * Pengembangan · Tahun").
 */
export async function listPengembanganDtprQuery(): Promise<PengembanganDtprRow[]> {
  const user = await requireCapability('entries.manage_own');
  const period = await getActivePeriodQuery();
  if (!period) return [];

  const prodiId = await getCurrentProdiId();
  const ownershipFilter = buildOwnershipFilter(user, getEntityConfig('pengembangan_dtpr'));

  const years = [period.ts2, period.ts1, period.ts];
  const yearIds = years.map((year) => year.id);
  const yearByIds = new Map(years.map((year) => [year.id, year]));

  const conditions = [eq(pengembanganDtprTable.prodiId, prodiId), inArray(pengembanganDtprTable.academicYearId, yearIds), isNull(pengembanganDtprTable.deletedAt)];
  if (ownershipFilter) conditions.push(ownershipFilter);

  const rows = await db
    .select({ entry: pengembanganDtprTable, dosenNama: dosenTable.nama, jenisLabel: refOptionTable.label })
    .from(pengembanganDtprTable)
    .innerJoin(dosenTable, eq(dosenTable.id, pengembanganDtprTable.dosenId))
    .leftJoin(refOptionTable, eq(refOptionTable.id, pengembanganDtprTable.jenisId))
    // `academicYearId` is a UUID, not chronological on its own — join the year row's `startYear`
    // so "then Tahun Akademik" actually sorts TS-2 before TS-1 before TS.
    .innerJoin(academicYearTable, eq(academicYearTable.id, pengembanganDtprTable.academicYearId))
    .where(and(...conditions))
    .orderBy(asc(dosenTable.nama), asc(academicYearTable.startYear));

  const evidenceMap = await loadEntryEvidenceMap(
    db,
    'pengembangan_dtpr',
    rows.map(({ entry }) => entry.id),
  );

  return rows.map(({ entry, dosenNama, jenisLabel }) => ({
    id: entry.id,
    dosenId: entry.dosenId,
    dosenNama,
    jenisId: entry.jenisId,
    jenisLabel,
    academicYearId: entry.academicYearId,
    // Always present: the row only reached here by matching `inArray(academicYearId, yearIds)` above.
    year: yearByIds.get(entry.academicYearId) ?? period.ts,
    keterangan: entry.keterangan,
    status: entry.status,
    rowVersion: entry.rowVersion,
    returnNote: entry.returnNote,
    buktiCount: evidenceMap.get(entry.id)?.bukti?.length ?? 0,
  }));
}
