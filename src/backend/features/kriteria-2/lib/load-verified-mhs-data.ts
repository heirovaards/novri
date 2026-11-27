import { and, eq, inArray, isNull } from 'drizzle-orm';
import { mhsDataTable } from '../../../db/tables/mhs-data.table';
import type { db } from '../../../db/client';
import { computeTotalMahasiswaBaru } from './compute-total-mahasiswa-baru';
import { computeTotalMahasiswaAktif } from './compute-total-mahasiswa-aktif';

type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];

export type VerifiedMhsData = { pendaftar: number; totalBaru: number; totalAktif: number };

/**
 * The one cross-table reader of 2.A.1 (PRD §9): per-year Pendaftar, Total Mahasiswa Baru and
 * Total Mahasiswa Aktif, read from its **verified** row only (the unique index on
 * `(prodi, academic_year)` means there is at most one live row per year, so "latest verified" is
 * just "the live row, if verified"). Three call sites: 2.A.2's V-12, 2.A.3's "Mahasiswa Baru"
 * `DerivedField` and V-13, and Daftar PS's Total Mahasiswa Aktif.
 *
 * Every requested year maps to either its data or `null` — never an absent key — so a caller
 * never has to special-case a missing entry versus one that was never asked for. `null` is also
 * PRD §10's "source missing" signal: the cross-table rule for that year is skipped, not warned,
 * and the form/compiler show the hint instead.
 */
export async function loadVerifiedMhsData(tx: typeof db | Tx, prodiId: string, yearIds: string[]): Promise<Record<string, VerifiedMhsData | null>> {
  const result: Record<string, VerifiedMhsData | null> = {};
  for (const yearId of yearIds) result[yearId] = null;
  if (yearIds.length === 0) return result;

  const rows = await tx
    .select()
    .from(mhsDataTable)
    .where(and(eq(mhsDataTable.prodiId, prodiId), inArray(mhsDataTable.academicYearId, yearIds), eq(mhsDataTable.status, 'verified'), isNull(mhsDataTable.deletedAt)));

  for (const row of rows) {
    result[row.academicYearId] = {
      pendaftar: row.pendaftar ?? 0,
      totalBaru: computeTotalMahasiswaBaru(row) ?? 0,
      totalAktif: computeTotalMahasiswaAktif(row) ?? 0,
    };
  }

  return result;
}
