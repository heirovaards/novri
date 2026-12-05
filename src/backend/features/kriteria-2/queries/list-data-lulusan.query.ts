import { and, eq, inArray, isNull } from 'drizzle-orm';
import type { EntryStatus } from '@shared/types/entry-status.type';
import type { ResolvedYear } from '@shared/types/period.type';
import { requireCapability } from '../../../auth/require-capability';
import { db } from '../../../db/client';
import { lulusanTable } from '../../../db/tables/lulusan.table';
import { getCurrentProdiId } from '../../../shared/get-current-prodi-id';
import { getActivePeriodQuery } from '../../period/queries/get-active-period.query';

export type DataLulusanEntry = {
  id: string;
  academicYearId: string;
  jumlahLulusan: number | null;
  jumlahTerlacak: number | null;
  rataTungguBulan: number | null;
  infokom: number | null;
  nonInfokom: number | null;
  multinasional: number | null;
  nasional: number | null;
  wirausaha: number | null;
  status: EntryStatus;
  rowVersion: number;
  returnNote: string | null;
};

export type DataLulusanYearCard = { year: ResolvedYear; entry: DataLulusanEntry | null };

/**
 * Every live row of Data Lulusan across TS-2..TS (PRD §8.17), one per `YearCardList` card —
 * including the years that have no row yet, so the screen can offer a blank card for them.
 * Unlike `loadVerifiedLulusan` (the verified-only cross-table reader this same table feeds), this
 * is the owner's own work screen: every status is read, not only `verified`. Mirrors
 * `listDataMahasiswaQuery` exactly, three years instead of four.
 *
 * `rataTungguBulan` is a pg `numeric` column, so Drizzle returns it as a string; this reader casts
 * it to `number | null` the same way `loadVerifiedLulusan` does, so every caller downstream deals
 * in plain numbers.
 */
export async function listDataLulusanQuery(): Promise<DataLulusanYearCard[]> {
  await requireCapability('entries.manage_all');
  const period = await getActivePeriodQuery();
  if (!period) return [];

  const prodiId = await getCurrentProdiId();
  const years = [period.ts2, period.ts1, period.ts];
  const yearIds = years.map((year) => year.id);

  const rows = await db
    .select()
    .from(lulusanTable)
    .where(and(eq(lulusanTable.prodiId, prodiId), inArray(lulusanTable.academicYearId, yearIds), isNull(lulusanTable.deletedAt)));

  const byYear = new Map(rows.map((row) => [row.academicYearId, row]));

  return years.map((year) => {
    const row = byYear.get(year.id);
    if (!row) return { year, entry: null };

    return {
      year,
      entry: {
        id: row.id,
        academicYearId: row.academicYearId,
        jumlahLulusan: row.jumlahLulusan,
        jumlahTerlacak: row.jumlahTerlacak,
        rataTungguBulan: row.rataTungguBulan === null ? null : Number(row.rataTungguBulan),
        infokom: row.infokom,
        nonInfokom: row.nonInfokom,
        multinasional: row.multinasional,
        nasional: row.nasional,
        wirausaha: row.wirausaha,
        status: row.status,
        rowVersion: row.rowVersion,
        returnNote: row.returnNote,
      },
    };
  });
}
