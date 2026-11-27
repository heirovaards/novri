import { and, eq, isNull } from 'drizzle-orm';
import type { db } from '../../../db/client';
import { cplTable } from '../../../db/tables/cpl.table';
import { cplPlTable } from '../../../db/tables/cpl-pl.table';
import { cpmkTable } from '../../../db/tables/cpmk.table';
import { cpmkMkTable } from '../../../db/tables/cpmk-mk.table';
import { mataKuliahTable } from '../../../db/tables/mata-kuliah.table';
import { mkPlTable } from '../../../db/tables/mk-pl.table';
import { profilLulusanTable } from '../../../db/tables/profil-lulusan.table';

type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];

export type UnmappedItem = { id: string; kode: string };

export type KurikulumCoverage = {
  mk: { total: number; mapped: number; unmapped: UnmappedItem[] };
  pl: { total: number };
  cpl: { total: number; mapped: number; unmapped: UnmappedItem[] };
  cpmk: { total: number; mapped: number; unmapped: UnmappedItem[] };
};

/**
 * PRD §8.16's three coverage checks ("every active Mata Kuliah maps to at least one PL, every
 * CPL maps to at least one PL, every CPMK maps to at least one Mata Kuliah") in one place: V-23,
 * `kurikulum_pemetaan`'s `computedFields` and `getKurikulumPemetaanQuery`'s bar all read this
 * instead of each re-deriving the three joins. Archived master rows are excluded by construction
 * (PRD: "archived master rows are excluded from matrices and compilers").
 */
export async function computeKurikulumCoverage(tx: typeof db | Tx, prodiId: string): Promise<KurikulumCoverage> {
  const [mk, pl, cpl, cpmk, mkPlRows, cplPlRows, cpmkMkRows] = await Promise.all([
    tx
      .select({ id: mataKuliahTable.id, kode: mataKuliahTable.kode })
      .from(mataKuliahTable)
      .where(and(eq(mataKuliahTable.prodiId, prodiId), isNull(mataKuliahTable.archivedAt))),
    tx
      .select({ id: profilLulusanTable.id })
      .from(profilLulusanTable)
      .where(and(eq(profilLulusanTable.prodiId, prodiId), isNull(profilLulusanTable.archivedAt))),
    tx
      .select({ id: cplTable.id, kode: cplTable.kode })
      .from(cplTable)
      .where(and(eq(cplTable.prodiId, prodiId), isNull(cplTable.archivedAt))),
    tx
      .select({ id: cpmkTable.id, kode: cpmkTable.kode })
      .from(cpmkTable)
      .innerJoin(cplTable, eq(cplTable.id, cpmkTable.cplId))
      .where(and(eq(cplTable.prodiId, prodiId), isNull(cpmkTable.archivedAt), isNull(cplTable.archivedAt))),
    tx.select({ mataKuliahId: mkPlTable.mataKuliahId }).from(mkPlTable),
    tx.select({ cplId: cplPlTable.cplId }).from(cplPlTable),
    tx.select({ cpmkId: cpmkMkTable.cpmkId }).from(cpmkMkTable),
  ]);

  const mappedMk = new Set(mkPlRows.map((row) => row.mataKuliahId));
  const mappedCpl = new Set(cplPlRows.map((row) => row.cplId));
  const mappedCpmk = new Set(cpmkMkRows.map((row) => row.cpmkId));

  const unmappedMk = mk.filter((row) => !mappedMk.has(row.id));
  const unmappedCpl = cpl.filter((row) => !mappedCpl.has(row.id));
  const unmappedCpmk = cpmk.filter((row) => !mappedCpmk.has(row.id));

  return {
    mk: { total: mk.length, mapped: mk.length - unmappedMk.length, unmapped: unmappedMk },
    pl: { total: pl.length },
    cpl: { total: cpl.length, mapped: cpl.length - unmappedCpl.length, unmapped: unmappedCpl },
    cpmk: { total: cpmk.length, mapped: cpmk.length - unmappedCpmk.length, unmapped: unmappedCpmk },
  };
}
