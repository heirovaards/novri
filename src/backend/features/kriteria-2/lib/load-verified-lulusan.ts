import { and, eq, inArray, isNull } from 'drizzle-orm';
import { lulusanTable } from '../../../db/tables/lulusan.table';
import type { db } from '../../../db/client';

type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];

export type VerifiedLulusan = {
  jumlahLulusan: number;
  jumlahTerlacak: number;
  rataTungguBulan: number | null;
  infokom: number;
  nonInfokom: number;
  multinasional: number;
  nasional: number;
  wirausaha: number;
};

/**
 * The cross-table reader of Data Lulusan (PRD §9), mirroring `loadVerifiedMhsData` exactly: per
 * year, the **verified** `lulusan` row only (the unique index on `(prodi, academic_year)` means
 * at most one live row per year). Two call sites: 2.B.6's "Jumlah alumni/lulusan dalam 3 tahun
 * terakhir" footer (summed across TS-2..TS by the caller) and 2.D's "Jumlah Lulusan" footer (one
 * year at a time). 2.B.4/2.B.5's own compilers read `lulusanTable` directly instead — this reader
 * is only for *other* tables' cross-reads.
 *
 * Every requested year maps to either its data or `null`, never an absent key, and `null` is also
 * PRD §10's "source missing" signal for whichever rule or footer reads it.
 */
export async function loadVerifiedLulusan(tx: typeof db | Tx, prodiId: string, yearIds: string[]): Promise<Record<string, VerifiedLulusan | null>> {
  const result: Record<string, VerifiedLulusan | null> = {};
  for (const yearId of yearIds) result[yearId] = null;
  if (yearIds.length === 0) return result;

  const rows = await tx
    .select()
    .from(lulusanTable)
    .where(and(eq(lulusanTable.prodiId, prodiId), inArray(lulusanTable.academicYearId, yearIds), eq(lulusanTable.status, 'verified'), isNull(lulusanTable.deletedAt)));

  for (const row of rows) {
    result[row.academicYearId] = {
      jumlahLulusan: row.jumlahLulusan ?? 0,
      jumlahTerlacak: row.jumlahTerlacak ?? 0,
      rataTungguBulan: row.rataTungguBulan === null ? null : Number(row.rataTungguBulan),
      infokom: row.infokom ?? 0,
      nonInfokom: row.nonInfokom ?? 0,
      multinasional: row.multinasional ?? 0,
      nasional: row.nasional ?? 0,
      wirausaha: row.wirausaha ?? 0,
    };
  }

  return result;
}
