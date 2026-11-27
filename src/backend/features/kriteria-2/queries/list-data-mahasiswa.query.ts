import { and, eq, inArray, isNull } from 'drizzle-orm';
import type { EntryStatus } from '@shared/types/entry-status.type';
import type { ResolvedYear } from '@shared/types/period.type';
import { requireCapability } from '../../../auth/require-capability';
import { db } from '../../../db/client';
import { mhsDataTable } from '../../../db/tables/mhs-data.table';
import { getCurrentProdiId } from '../../../shared/get-current-prodi-id';
import { getActivePeriodQuery } from '../../period/queries/get-active-period.query';

export type DataMahasiswaEntry = {
  id: string;
  academicYearId: string;
  dayaTampung: number | null;
  pendaftar: number | null;
  pendaftarAfirmasi: number | null;
  pendaftarKk: number | null;
  baruRegDiterima: number | null;
  baruRegAfirmasi: number | null;
  baruRegKk: number | null;
  baruRplDiterima: number | null;
  baruRplAfirmasi: number | null;
  baruRplKk: number | null;
  aktifRegDiterima: number | null;
  aktifRegAfirmasi: number | null;
  aktifRegKk: number | null;
  aktifRplDiterima: number | null;
  aktifRplAfirmasi: number | null;
  aktifRplKk: number | null;
  status: EntryStatus;
  rowVersion: number;
  returnNote: string | null;
};

export type DataMahasiswaYearCard = { year: ResolvedYear; entry: DataMahasiswaEntry | null };

/**
 * Every live row of Tabel 2.A.1 Data Mahasiswa across TS-3..TS (PRD §8.11), one per
 * `YearCardList` card — including the years that have no row yet, so the screen can offer a
 * blank card for them. Unlike `loadVerifiedMhsData` (the verified-only cross-table reader this
 * same table feeds), this is the owner's own work screen: every status is read, not only
 * `verified`.
 *
 * No `buktiCount` here: nothing on the year-card (DESIGN §8: Pendaftar / Total Mahasiswa Baru /
 * Total Mahasiswa Aktif only) shows it, and the screen fetches the open year's actual evidence
 * files through `listEntryEvidenceQuery` instead of a count. No totals either — "Total Mahasiswa
 * Baru/Aktif" are computed for display only, by the form (import-boundary: a frontend file may
 * not reach `src/backend/features/kriteria-2/lib`) and by `loadVerifiedMhsData` for cross-table
 * reads; this query stays a plain reader of the raw columns.
 */
export async function listDataMahasiswaQuery(): Promise<DataMahasiswaYearCard[]> {
  await requireCapability('entries.manage_all');
  const period = await getActivePeriodQuery();
  if (!period) return [];

  const prodiId = await getCurrentProdiId();
  const years = [period.ts3, period.ts2, period.ts1, period.ts];
  const yearIds = years.map((year) => year.id);

  const rows = await db
    .select()
    .from(mhsDataTable)
    .where(and(eq(mhsDataTable.prodiId, prodiId), inArray(mhsDataTable.academicYearId, yearIds), isNull(mhsDataTable.deletedAt)));

  const byYear = new Map(rows.map((row) => [row.academicYearId, row]));

  return years.map((year) => {
    const row = byYear.get(year.id);
    if (!row) return { year, entry: null };

    return {
      year,
      entry: {
        id: row.id,
        academicYearId: row.academicYearId,
        dayaTampung: row.dayaTampung,
        pendaftar: row.pendaftar,
        pendaftarAfirmasi: row.pendaftarAfirmasi,
        pendaftarKk: row.pendaftarKk,
        baruRegDiterima: row.baruRegDiterima,
        baruRegAfirmasi: row.baruRegAfirmasi,
        baruRegKk: row.baruRegKk,
        baruRplDiterima: row.baruRplDiterima,
        baruRplAfirmasi: row.baruRplAfirmasi,
        baruRplKk: row.baruRplKk,
        aktifRegDiterima: row.aktifRegDiterima,
        aktifRegAfirmasi: row.aktifRegAfirmasi,
        aktifRegKk: row.aktifRegKk,
        aktifRplDiterima: row.aktifRplDiterima,
        aktifRplAfirmasi: row.aktifRplAfirmasi,
        aktifRplKk: row.aktifRplKk,
        status: row.status,
        rowVersion: row.rowVersion,
        returnNote: row.returnNote,
      },
    };
  });
}
