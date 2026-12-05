import { and, asc, eq, isNull } from 'drizzle-orm';
import type { EntryStatus } from '@shared/types/entry-status.type';
import { requireCapability } from '../../../auth/require-capability';
import { buildOwnershipFilter } from '../../../lkps/workflow/build-ownership-filter';
import { getEntityConfig } from '../../../lkps/workflow/get-entity-config';
import { buildYearRank } from '../../../lkps/compilers/helpers/build-year-rank';
import { loadEntryEvidenceMap } from '../../../lkps/compilers/helpers/load-entry-evidence-map';
import { db } from '../../../db/client';
import { dosenTable } from '../../../db/tables/dosen.table';
import { publikasiTable } from '../../../db/tables/publikasi.table';
import { tridharmaTable } from '../../../db/tables/tridharma.table';
import { getCurrentProdiId } from '../../../shared/get-current-prodi-id';
import { getActivePeriodQuery } from '../../period/queries/get-active-period.query';

export type PublikasiRow = {
  id: string;
  dosenId: string;
  dosenNama: string;
  judul: string | null;
  jenis: string | null;
  academicYearId: string | null;
  tridharmaId: string | null;
  tridharmaJudul: string | null;
  urlDoi: string | null;
  status: EntryStatus;
  rowVersion: number;
  returnNote: string | null;
  buktiCount: number;
};

/**
 * Every live row of Tabel 3.C.2 Publikasi Penelitian in the active period, for `PublikasiPanel`.
 *
 * Gated on `entries.manage_own`, then narrowed by `buildOwnershipFilter` the same way
 * `listEwmpQuery` is — a DTPR sees only their own rows, since `publikasi.ownerMode` is `'dosen'`.
 * Unlike EWMP's one-row-per-TS-year, `academicYearId` is not part of the filter here: a DTPR may
 * have several Publikasi across TS-2..TS, matching PRD §8.25's "many rows per DTPR" shape.
 *
 * Ordered by Nama DTPR, then Tahun, then Judul (PRD §8.25).
 */
export async function listPublikasiQuery(): Promise<PublikasiRow[]> {
  const user = await requireCapability('entries.manage_own');
  const period = await getActivePeriodQuery();
  if (!period) return [];

  const prodiId = await getCurrentProdiId();
  const ownershipFilter = buildOwnershipFilter(user, getEntityConfig('publikasi'));

  const conditions = [eq(publikasiTable.prodiId, prodiId), isNull(publikasiTable.deletedAt)];
  if (ownershipFilter) conditions.push(ownershipFilter);

  const rows = await db
    .select({ entry: publikasiTable, dosenNama: dosenTable.nama, tridharmaJudul: tridharmaTable.judul })
    .from(publikasiTable)
    .innerJoin(dosenTable, eq(dosenTable.id, publikasiTable.dosenId))
    .leftJoin(tridharmaTable, eq(tridharmaTable.id, publikasiTable.tridharmaId))
    .where(and(...conditions))
    .orderBy(asc(dosenTable.nama), buildYearRank(publikasiTable.academicYearId, period), asc(publikasiTable.judul));

  const evidenceMap = await loadEntryEvidenceMap(
    db,
    'publikasi',
    rows.map(({ entry }) => entry.id),
  );

  return rows.map(({ entry, dosenNama, tridharmaJudul }) => ({
    id: entry.id,
    dosenId: entry.dosenId,
    dosenNama,
    judul: entry.judul,
    jenis: entry.jenis,
    academicYearId: entry.academicYearId,
    tridharmaId: entry.tridharmaId,
    tridharmaJudul,
    urlDoi: entry.urlDoi,
    status: entry.status,
    rowVersion: entry.rowVersion,
    returnNote: entry.returnNote,
    buktiCount: evidenceMap.get(entry.id)?.bukti?.length ?? 0,
  }));
}
