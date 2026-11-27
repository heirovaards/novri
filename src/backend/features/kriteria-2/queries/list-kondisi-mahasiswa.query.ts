import { and, eq, inArray, isNull } from 'drizzle-orm';
import type { EntryStatus } from '@shared/types/entry-status.type';
import type { FileRef } from '@shared/types/file-ref.type';
import type { ResolvedYear } from '@shared/types/period.type';
import { requireCapability } from '../../../auth/require-capability';
import { loadVerifiedMhsData } from '../lib/load-verified-mhs-data';
import { db } from '../../../db/client';
import { evidenceLinkTable } from '../../../db/tables/evidence-link.table';
import { fileTable } from '../../../db/tables/file.table';
import { mhsKondisiTable } from '../../../db/tables/mhs-kondisi.table';
import { getCurrentProdiId } from '../../../shared/get-current-prodi-id';
import { getActivePeriodQuery } from '../../period/queries/get-active-period.query';

export type KondisiMahasiswaCard = {
  year: ResolvedYear;
  /** `null` when the cohort has no row yet — the card shows "Belum diisi". */
  row: {
    id: string;
    aktifTs: number | null;
    lulusTs: number | null;
    doTs: number | null;
    status: EntryStatus;
    rowVersion: number;
    returnNote: string | null;
    bukti: FileRef[];
  } | null;
  /** Total Mahasiswa Baru of this cohort from 2.A.1's **verified** row; `null` = PRD §10's "source missing" (the hint, V-13 skipped). */
  verifiedBaru: number | null;
};

/**
 * The three cohort cards (TS-2, TS-1, TS) of Tabel 2.A.3 Kondisi Jumlah Mahasiswa, for
 * `KondisiMahasiswaPanel`. One call rather than a list query plus a per-card getter: there are
 * never more than three rows, and the panel always needs every cohort's card (and its
 * `verifiedBaru`) to render the `YearCardList`, not just the selected one.
 *
 * `loadVerifiedMhsData` is called here, not from the screen: screens are frontend code and the
 * import-boundary rule refuses `src/backend/**\/lib` from there, so this query is where the
 * cross-table read and the live row join.
 */
export async function listKondisiMahasiswaQuery(): Promise<KondisiMahasiswaCard[]> {
  await requireCapability('entries.manage_all');
  const period = await getActivePeriodQuery();
  if (!period) return [];

  const prodiId = await getCurrentProdiId();
  const years = [period.ts2, period.ts1, period.ts];
  const cohortYearIds = years.map((year) => year.id);

  const [rows, verified] = await Promise.all([
    db
      .select()
      .from(mhsKondisiTable)
      .where(and(eq(mhsKondisiTable.prodiId, prodiId), eq(mhsKondisiTable.periodId, period.id), isNull(mhsKondisiTable.deletedAt))),
    loadVerifiedMhsData(db, prodiId, cohortYearIds),
  ]);

  const rowIds = rows.map((row) => row.id);
  const evidenceByEntry = new Map<string, FileRef[]>();
  if (rowIds.length > 0) {
    const links = await db
      .select({ entityId: evidenceLinkTable.entityId, fileId: fileTable.id, name: fileTable.originalName, size: fileTable.sizeBytes, mime: fileTable.mime })
      .from(evidenceLinkTable)
      .innerJoin(fileTable, eq(fileTable.id, evidenceLinkTable.fileId))
      .where(and(eq(evidenceLinkTable.entityType, 'mhs_kondisi'), eq(evidenceLinkTable.slot, 'bukti'), inArray(evidenceLinkTable.entityId, rowIds)));
    for (const link of links) {
      const files = evidenceByEntry.get(link.entityId) ?? [];
      files.push({ id: link.fileId, name: link.name, size: link.size, mime: link.mime });
      evidenceByEntry.set(link.entityId, files);
    }
  }

  const byYear = new Map(rows.map((row) => [row.cohortYearId, row]));

  return years.map((year) => {
    const row = byYear.get(year.id);
    return {
      year,
      row: row
        ? {
            id: row.id,
            aktifTs: row.aktifTs,
            lulusTs: row.lulusTs,
            doTs: row.doTs,
            status: row.status,
            rowVersion: row.rowVersion,
            returnNote: row.returnNote,
            bukti: evidenceByEntry.get(row.id) ?? [],
          }
        : null,
      verifiedBaru: verified[year.id]?.totalBaru ?? null,
    };
  });
}
