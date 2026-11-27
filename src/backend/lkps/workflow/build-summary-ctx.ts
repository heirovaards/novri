import { inArray } from 'drizzle-orm';
import type { ResolvedPeriod } from '@shared/types/period.type';
import type { db } from '../../db/client';
import { academicYearTable } from '../../db/tables/academic-year.table';
import { dosenTable } from '../../db/tables/dosen.table';
import { mitraTable } from '../../db/tables/mitra.table';
import { refOptionTable } from '../../db/tables/ref-option.table';
import { computeKurikulumCoverage } from '../../features/kriteria-2/lib/compute-kurikulum-coverage';
import type { EntityConfig, SummaryCtx } from './entity-registry';

type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];

const emptyCtx: SummaryCtx = { dosenNama: null, yearLabel: null, refLabel: null };

/**
 * Resolves the names a one-line `summary` needs, for a batch of rows of one entity, in one query
 * per source rather than one per row — the verification queue builds a page of these at once.
 *
 * Which column holds each id comes from `EntityConfig.summarySources`, never from guessing, and
 * the defaults (`ownerDosenId`, `academicYearId`) cover most entities. A year inside the active
 * period reads back as its TS label, which is what the instrument speaks; a cohort or a year
 * outside the period falls back to the academic year's own label.
 *
 * Returns a map keyed by row id. A row whose sources are all empty gets an all-null context
 * rather than a missing entry, so `summary` never has to null-check the map itself.
 */
export async function buildSummaryCtx(tx: typeof db | Tx, config: EntityConfig, rows: Record<string, unknown>[], period: ResolvedPeriod): Promise<Map<string, SummaryCtx>> {
  const result = new Map<string, SummaryCtx>();
  if (rows.length === 0) return result;

  const dosenColumn = config.summarySources?.dosen ?? 'ownerDosenId';
  const yearColumn = config.summarySources?.year ?? 'academicYearId';
  const refSource = config.summarySources?.ref;

  const idsOf = (column: string): string[] => [...new Set(rows.map((row) => row[column]).filter((value): value is string => typeof value === 'string'))];

  const dosenIds = idsOf(dosenColumn);
  const yearIds = idsOf(yearColumn);
  const refIds = refSource ? idsOf(refSource.column) : [];

  const [dosenNames, yearLabels, refLabels] = await Promise.all([
    dosenIds.length === 0 ? Promise.resolve(new Map<string, string>()) : tx.select({ id: dosenTable.id, nama: dosenTable.nama }).from(dosenTable).where(inArray(dosenTable.id, dosenIds)).then(toMap('nama')),
    yearIds.length === 0
      ? Promise.resolve(new Map<string, string>())
      : tx.select({ id: academicYearTable.id, label: academicYearTable.label }).from(academicYearTable).where(inArray(academicYearTable.id, yearIds)).then(toMap('label')),
    refIds.length === 0 || !refSource
      ? Promise.resolve(new Map<string, string>())
      : refSource.source === 'mitra'
        ? tx.select({ id: mitraTable.id, nama: mitraTable.nama }).from(mitraTable).where(inArray(mitraTable.id, refIds)).then(toMap('nama'))
        : tx.select({ id: refOptionTable.id, label: refOptionTable.label }).from(refOptionTable).where(inArray(refOptionTable.id, refIds)).then(toMap('label')),
  ]);

  const tsLabels = new Map<string, string>([
    [period.ts3.id, period.ts3.label],
    [period.ts2.id, period.ts2.label],
    [period.ts1.id, period.ts1.label],
    [period.ts.id, period.ts.label],
  ]);

  // `kurikulum_pemetaan` only — a one-row-per-period entity with no column `summarySources`
  // could point at, so this reads the same coverage join V-23 and `computedFields` already run,
  // instead of adding a column lookup for a single-row entity.
  let coverageLabel: string | null = null;
  if (config.summarySources?.coverage) {
    const prodiId = rows.find((row) => typeof row.prodiId === 'string')?.prodiId as string | undefined;
    if (prodiId) {
      const coverage = await computeKurikulumCoverage(tx, prodiId);
      coverageLabel = `${coverage.mk.mapped} MK · ${coverage.cpl.mapped} CPL · ${coverage.cpmk.mapped} CPMK`;
    }
  }

  for (const row of rows) {
    const id = row.id;
    if (typeof id !== 'string') continue;

    const dosenId = row[dosenColumn];
    const yearId = row[yearColumn];
    const refId = refSource ? row[refSource.column] : null;

    result.set(id, {
      ...emptyCtx,
      dosenNama: typeof dosenId === 'string' ? (dosenNames.get(dosenId) ?? null) : null,
      yearLabel: typeof yearId === 'string' ? (tsLabels.get(yearId) ?? yearLabels.get(yearId) ?? null) : null,
      refLabel: typeof refId === 'string' ? (refLabels.get(refId) ?? null) : null,
      coverageLabel,
    });
  }

  return result;
}

function toMap(valueKey: 'nama' | 'label') {
  return (rows: Record<string, unknown>[]): Map<string, string> => {
    const map = new Map<string, string>();
    for (const row of rows) {
      const id = row.id;
      const value = row[valueKey];
      if (typeof id === 'string' && typeof value === 'string') map.set(id, value);
    }
    return map;
  };
}
