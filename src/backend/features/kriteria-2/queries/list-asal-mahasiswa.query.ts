import { and, eq, inArray, isNull } from 'drizzle-orm';
import type { EntryStatus } from '@shared/types/entry-status.type';
import { asalMahasiswaValues } from '@shared/constants/asal-mahasiswa-values';
import type { AsalMahasiswa } from '@shared/constants/asal-mahasiswa-values';
import { requireCapability } from '../../../auth/require-capability';
import { db } from '../../../db/client';
import { evidenceLinkTable } from '../../../db/tables/evidence-link.table';
import { mhsAsalTable } from '../../../db/tables/mhs-asal.table';
import { mhsAsalTahunTable } from '../../../db/tables/mhs-asal-tahun.table';
import { getCurrentProdiId } from '../../../shared/get-current-prodi-id';
import { getActivePeriodQuery } from '../../period/queries/get-active-period.query';

export type AsalMahasiswaRow = {
  id: string;
  kategori: AsalMahasiswa;
  kategoriLabel: string;
  rincian: string | null;
  ts2: number | null;
  ts1: number | null;
  ts: number | null;
  evidenceCount: number;
  status: EntryStatus;
  rowVersion: number;
  returnNote: string | null;
};

const KATEGORI_LABELS = new Map(asalMahasiswaValues.map((option) => [option.value, option.label]));
const KATEGORI_ORDER = new Map(asalMahasiswaValues.map((option, index) => [option.value, index]));

/**
 * Every live row of Tabel 2.A.2 Keragaman Asal Mahasiswa, for the work screen's list.
 *
 * `mhs_asal` is `year_values`-anchored (TRD §11): the parent row carries no year column of its
 * own, so this reads every live row of the prodi and resolves TS-2/TS-1/TS from the active
 * period's `mhs_asal_tahun` children instead of filtering the parent query by it. Order matches
 * PRD §8.12: the six categories in their instrument order, then Rincian alphabetically within a
 * category — the same order `compileTable2a2AsalMahasiswa` groups rows by, though this list stays
 * flat (DESIGN §8's "Asal Mahasiswa (+ Rincian below)" row), unlike the official table's grouping.
 */
export async function listAsalMahasiswaQuery(): Promise<AsalMahasiswaRow[]> {
  await requireCapability('entries.manage_all');
  const period = await getActivePeriodQuery();
  if (!period) return [];

  const prodiId = await getCurrentProdiId();

  const records = await db
    .select({
      id: mhsAsalTable.id,
      status: mhsAsalTable.status,
      rowVersion: mhsAsalTable.rowVersion,
      kategori: mhsAsalTable.kategori,
      rincian: mhsAsalTable.rincian,
      returnNote: mhsAsalTable.returnNote,
    })
    .from(mhsAsalTable)
    .where(and(eq(mhsAsalTable.prodiId, prodiId), isNull(mhsAsalTable.deletedAt)));

  const ids = records.map((record) => record.id);

  const [years, evidence] =
    ids.length === 0
      ? [[], []]
      : await Promise.all([
          db.select({ mhsAsalId: mhsAsalTahunTable.mhsAsalId, academicYearId: mhsAsalTahunTable.academicYearId, jumlah: mhsAsalTahunTable.jumlah }).from(mhsAsalTahunTable).where(inArray(mhsAsalTahunTable.mhsAsalId, ids)),
          db.select({ entityId: evidenceLinkTable.entityId }).from(evidenceLinkTable).where(and(eq(evidenceLinkTable.entityType, 'mhs_asal'), inArray(evidenceLinkTable.entityId, ids))),
        ]);

  const amountsByEntry = new Map<string, Map<string, number>>();
  for (const year of years) {
    const byYear = amountsByEntry.get(year.mhsAsalId) ?? new Map<string, number>();
    byYear.set(year.academicYearId, year.jumlah);
    amountsByEntry.set(year.mhsAsalId, byYear);
  }

  const evidenceCountByEntry = new Map<string, number>();
  for (const link of evidence) evidenceCountByEntry.set(link.entityId, (evidenceCountByEntry.get(link.entityId) ?? 0) + 1);

  const sorted = [...records].sort((a, b) => {
    const order = (KATEGORI_ORDER.get(a.kategori) ?? 0) - (KATEGORI_ORDER.get(b.kategori) ?? 0);
    if (order !== 0) return order;
    return (a.rincian ?? '').localeCompare(b.rincian ?? '');
  });

  return sorted.map((record) => {
    const byYear = amountsByEntry.get(record.id);
    return {
      id: record.id,
      kategori: record.kategori,
      kategoriLabel: KATEGORI_LABELS.get(record.kategori) ?? record.kategori,
      rincian: record.rincian,
      ts2: byYear?.get(period.ts2.id) ?? null,
      ts1: byYear?.get(period.ts1.id) ?? null,
      ts: byYear?.get(period.ts.id) ?? null,
      evidenceCount: evidenceCountByEntry.get(record.id) ?? 0,
      status: record.status,
      rowVersion: record.rowVersion,
      returnNote: record.returnNote,
    };
  });
}
