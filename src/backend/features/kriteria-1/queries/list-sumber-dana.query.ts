import { and, asc, eq, inArray, isNull } from 'drizzle-orm';
import type { EntryStatus } from '@shared/types/entry-status.type';
import { requireCapability } from '../../../auth/require-capability';
import { db } from '../../../db/client';
import { danaTable } from '../../../db/tables/dana.table';
import { danaTahunTable } from '../../../db/tables/dana-tahun.table';
import { evidenceLinkTable } from '../../../db/tables/evidence-link.table';
import { refOptionTable } from '../../../db/tables/ref-option.table';
import { getCurrentProdiId } from '../../../shared/get-current-prodi-id';
import { getActivePeriodQuery } from '../../period/queries/get-active-period.query';

export type SumberDanaRow = {
  id: string;
  kategoriId: string | null;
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
 * Every live row of Tabel 1.A.2 Sumber Pendanaan UPPS/PS, for the work screen's list.
 *
 * `dana` is `year_values`-anchored (TRD §11): the parent row carries no period or year column of
 * its own, so this reads every live row of the prodi and resolves TS-2/TS-1/TS from the active
 * period's `dana_tahun` children instead of filtering the parent query by it. Order matches PRD
 * §8.6: reference-list entries first (`ref_option.sort`), then "Lainnya" labels alphabetically —
 * the same order `compileDanaTable` uses for the official table.
 */
export async function listSumberDanaQuery(): Promise<SumberDanaRow[]> {
  await requireCapability('entries.manage_all');
  const period = await getActivePeriodQuery();
  if (!period) return [];

  const prodiId = await getCurrentProdiId();

  const records = await db
    .select({
      id: danaTable.id,
      status: danaTable.status,
      rowVersion: danaTable.rowVersion,
      kategoriId: danaTable.kategoriId,
      labelCustom: danaTable.labelCustom,
      returnNote: danaTable.returnNote,
      refLabel: refOptionTable.label,
      refSort: refOptionTable.sort,
    })
    .from(danaTable)
    .leftJoin(refOptionTable, eq(refOptionTable.id, danaTable.kategoriId))
    .where(and(eq(danaTable.prodiId, prodiId), eq(danaTable.kind, 'sumber'), isNull(danaTable.deletedAt)))
    .orderBy(asc(refOptionTable.sort), asc(danaTable.labelCustom));

  const danaIds = records.map((record) => record.id);

  const [years, evidence] =
    danaIds.length === 0
      ? [[], []]
      : await Promise.all([
          db
            .select({ danaId: danaTahunTable.danaId, academicYearId: danaTahunTable.academicYearId, amountRp: danaTahunTable.amountRp })
            .from(danaTahunTable)
            .where(inArray(danaTahunTable.danaId, danaIds)),
          db
            .select({ entityId: evidenceLinkTable.entityId })
            .from(evidenceLinkTable)
            .where(and(eq(evidenceLinkTable.entityType, 'dana'), inArray(evidenceLinkTable.entityId, danaIds))),
        ]);

  const amountsByDana = new Map<string, Map<string, number>>();
  for (const year of years) {
    const byYear = amountsByDana.get(year.danaId) ?? new Map<string, number>();
    byYear.set(year.academicYearId, year.amountRp);
    amountsByDana.set(year.danaId, byYear);
  }

  const evidenceCountByDana = new Map<string, number>();
  for (const link of evidence) evidenceCountByDana.set(link.entityId, (evidenceCountByDana.get(link.entityId) ?? 0) + 1);

  // Reference rows are already ordered by `ref_option.sort` from the query; custom labels sort
  // alphabetically within their own group, same split `compileDanaTable` uses.
  const sorted = [...records].sort((a, b) => {
    if (a.kategoriId && b.kategoriId) return 0;
    if (a.kategoriId && !b.kategoriId) return -1;
    if (!a.kategoriId && b.kategoriId) return 1;
    return (a.labelCustom ?? '').localeCompare(b.labelCustom ?? '');
  });

  return sorted.map((record) => {
    const byYear = amountsByDana.get(record.id);
    return {
      id: record.id,
      kategoriId: record.kategoriId,
      labelCustom: record.labelCustom,
      label: record.refLabel ?? record.labelCustom ?? '—',
      ts2: byYear?.get(period.ts2.id) ?? null,
      ts1: byYear?.get(period.ts1.id) ?? null,
      ts: byYear?.get(period.ts.id) ?? null,
      evidenceCount: evidenceCountByDana.get(record.id) ?? 0,
      status: record.status,
      rowVersion: record.rowVersion,
      returnNote: record.returnNote,
    };
  });
}
