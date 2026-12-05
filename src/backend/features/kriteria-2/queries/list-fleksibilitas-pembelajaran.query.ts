import { and, asc, eq, inArray, isNull } from 'drizzle-orm';
import type { EntryStatus } from '@shared/types/entry-status.type';
import { requireCapability } from '../../../auth/require-capability';
import { db } from '../../../db/client';
import { evidenceLinkTable } from '../../../db/tables/evidence-link.table';
import { fleksibilitasTable } from '../../../db/tables/fleksibilitas.table';
import { fleksibilitasTahunTable } from '../../../db/tables/fleksibilitas-tahun.table';
import { refOptionTable } from '../../../db/tables/ref-option.table';
import { getCurrentProdiId } from '../../../shared/get-current-prodi-id';
import { getActivePeriodQuery } from '../../period/queries/get-active-period.query';

export type FleksibilitasPembelajaranRow = {
  id: string;
  bentukId: string | null;
  labelCustom: string | null;
  label: string;
  ts2: number | null;
  ts1: number | null;
  ts: number | null;
  evidenceCount: number;
  status: EntryStatus;
  rowVersion: number;
  returnNote: string | null;
};

/**
 * Every live row of Tabel 2.C Fleksibilitas Dalam Proses Pembelajaran, for the work screen's
 * list.
 *
 * `fleksibilitas` is `year_values`-anchored (TRD §11): the parent row carries no period or year
 * column of its own, so this reads every live row of the prodi and resolves TS-2/TS-1/TS from the
 * active period's `fleksibilitas_tahun` children instead of filtering the parent query by it.
 * Order matches PRD §8.19: reference-list entries first (`ref_option.sort`), then "Lainnya"
 * labels alphabetically — the same order `compileTable2cFleksibilitasPembelajaran` uses for the
 * official table.
 */
export async function listFleksibilitasPembelajaranQuery(): Promise<FleksibilitasPembelajaranRow[]> {
  await requireCapability('entries.manage_all');
  const period = await getActivePeriodQuery();
  if (!period) return [];

  const prodiId = await getCurrentProdiId();

  const records = await db
    .select({
      id: fleksibilitasTable.id,
      status: fleksibilitasTable.status,
      rowVersion: fleksibilitasTable.rowVersion,
      bentukId: fleksibilitasTable.bentukId,
      labelCustom: fleksibilitasTable.labelCustom,
      returnNote: fleksibilitasTable.returnNote,
      refLabel: refOptionTable.label,
      refSort: refOptionTable.sort,
    })
    .from(fleksibilitasTable)
    .leftJoin(refOptionTable, eq(refOptionTable.id, fleksibilitasTable.bentukId))
    .where(and(eq(fleksibilitasTable.prodiId, prodiId), isNull(fleksibilitasTable.deletedAt)))
    .orderBy(asc(refOptionTable.sort), asc(fleksibilitasTable.labelCustom));

  const ids = records.map((record) => record.id);

  const [years, evidence] =
    ids.length === 0
      ? [[], []]
      : await Promise.all([
          db
            .select({ fleksibilitasId: fleksibilitasTahunTable.fleksibilitasId, academicYearId: fleksibilitasTahunTable.academicYearId, jumlah: fleksibilitasTahunTable.jumlah })
            .from(fleksibilitasTahunTable)
            .where(inArray(fleksibilitasTahunTable.fleksibilitasId, ids)),
          db
            .select({ entityId: evidenceLinkTable.entityId })
            .from(evidenceLinkTable)
            .where(and(eq(evidenceLinkTable.entityType, 'fleksibilitas'), inArray(evidenceLinkTable.entityId, ids))),
        ]);

  const amountsByEntry = new Map<string, Map<string, number>>();
  for (const year of years) {
    const byYear = amountsByEntry.get(year.fleksibilitasId) ?? new Map<string, number>();
    byYear.set(year.academicYearId, year.jumlah);
    amountsByEntry.set(year.fleksibilitasId, byYear);
  }

  const evidenceCountByEntry = new Map<string, number>();
  for (const link of evidence) evidenceCountByEntry.set(link.entityId, (evidenceCountByEntry.get(link.entityId) ?? 0) + 1);

  // Reference rows are already ordered by `ref_option.sort` from the query; custom labels sort
  // alphabetically within their own group, same split `compileTable2cFleksibilitasPembelajaran` uses.
  const sorted = [...records].sort((a, b) => {
    if (a.bentukId && b.bentukId) return 0;
    if (a.bentukId && !b.bentukId) return -1;
    if (!a.bentukId && b.bentukId) return 1;
    return (a.labelCustom ?? '').localeCompare(b.labelCustom ?? '');
  });

  return sorted.map((record) => {
    const byYear = amountsByEntry.get(record.id);
    return {
      id: record.id,
      bentukId: record.bentukId,
      labelCustom: record.labelCustom,
      label: record.refLabel ?? record.labelCustom ?? '—',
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
