import { and, eq, inArray, isNull, type SQL } from 'drizzle-orm';
import { getTableColumns } from 'drizzle-orm';
import type { AnyColumn } from 'drizzle-orm';
import type { EntityType } from '@shared/types/entity-type.type';
import type { ResolvedPeriod } from '@shared/types/period.type';
import { DomainError } from '../../shared/domain-error';
import type { db } from '../../db/client';
import { getEntityConfig } from './get-entity-config';
import { getPeriodYearIds } from './get-period-year-ids';

type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];

type ListPeriodEntriesArgs = {
  prodiId: string;
  period: ResolvedPeriod;
  entityType: EntityType;
  /**
   * Any extra condition to AND onto the anchor rules — typically the official table's
   * `rowFilter`, but a caller narrowing further (the verification queue filters by status, owner
   * and age) passes its own here rather than re-deriving the anchors.
   */
  rowFilter?: SQL;
};

/**
 * Which rows of an entity belong to the active period, per TRD §11's four anchor cases. One
 * implementation for every caller — "Periksa Semua", both table-status functions, Nihil's
 * live-entry check and the verification queue — because the anchor rules are registry semantics
 * and three copies of them would drift.
 *
 * Deleted rows are always excluded and the prodi is always applied, so no caller has to remember
 * either.
 */
export async function listPeriodEntries(tx: typeof db | Tx, args: ListPeriodEntriesArgs): Promise<Record<string, unknown>[]> {
  const config = getEntityConfig(args.entityType);
  const columns = getTableColumns(config.table) as Record<string, AnyColumn | undefined>;

  const prodiId = columns.prodiId;
  const deletedAt = columns.deletedAt;
  if (!prodiId || !deletedAt) throw new DomainError('UNEXPECTED', `Tabel entitas ${args.entityType} tidak memakai workflowColumns().`);

  const conditions: SQL[] = [eq(prodiId, args.prodiId), isNull(deletedAt)];

  if (config.anchor === 'period') {
    const periodId = columns.periodId;
    if (!periodId) throw new DomainError('UNEXPECTED', `Entitas ${args.entityType} ber-anchor period tetapi tidak punya kolom period_id.`);
    conditions.push(eq(periodId, args.period.id));
  }

  if (config.anchor === 'year') {
    const academicYearId = columns.academicYearId;
    if (!academicYearId) throw new DomainError('UNEXPECTED', `Entitas ${args.entityType} ber-anchor year tetapi tidak punya kolom academic_year_id.`);
    conditions.push(inArray(academicYearId, getPeriodYearIds(args.period, config.yearRange)));
  }

  // `year_values` and `none` read every live row of the prodi: the year lives on child rows for
  // the first and nowhere for the second, so neither narrows here (TRD §11).

  const filtered = args.rowFilter ? [...conditions, args.rowFilter] : conditions;
  const rows = await tx
    .select()
    .from(config.table)
    .where(and(...filtered));

  return rows as Record<string, unknown>[];
}
