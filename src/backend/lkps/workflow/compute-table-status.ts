import { and, count, eq, getTableColumns, inArray } from 'drizzle-orm';
import type { AnyColumn } from 'drizzle-orm';
import type { ResolvedPeriod } from '@shared/types/period.type';
import type { TableStatus } from '@shared/types/table-status.type';
import type { db } from '../../db/client';
import { periodTableFlagTable } from '../../db/tables/period-table-flag.table';
import { getTableDefinition } from '../registry/get-table-definition';
import type { LkpsTableDefinition } from '../registry/lkps-table-registry';
import { runTableRules } from '../validation/run-table-rules';
import type { TableRuleResult } from '../validation/run-table-rules';
import { getEntityConfig } from './get-entity-config';
import { getPeriodYearIds } from './get-period-year-ids';

type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];

export type TableStatusResult = {
  tableCode: string;
  status: TableStatus;
  isNihil: boolean;
  nihilNote: string | null;
};

type ComputeTableStatusArgs = {
  tableCode: string;
  prodiId: string;
  period: ResolvedPeriod;
  /** Already-checked entries, when the caller has them (`computeAllTableStatuses`). */
  entries?: TableRuleResult[];
  /** The table's flag row, when already loaded; `null` means loaded and absent. */
  flag?: { isNihil: boolean; note: string | null } | null;
};

/**
 * One official table's status, as PRD §4.6 defines the four values (TRD §13.5).
 *
 * The order the conditions are read in is the PRD's: an empty table is `not_started` unless it is
 * marked Nihil, anything missing or unfinished is `incomplete`, a table waiting only on the
 * Kaprodi is `awaiting_verification`, and everything verified is `complete`.
 */
export async function computeTableStatus(tx: typeof db | Tx, args: ComputeTableStatusArgs): Promise<TableStatusResult> {
  const definition = getTableDefinition(args.tableCode);
  const flag = args.flag === undefined ? await loadFlag(tx, args.period.id, definition.code) : args.flag;
  const entries = args.entries ?? (await runTableRules(tx, { tableCode: definition.code, prodiId: args.prodiId, period: args.period }));

  const common = { tableCode: definition.code, isNihil: flag?.isNihil ?? false, nihilNote: flag?.note ?? null };

  // D-19: Nihil is what makes an empty table complete. `saveEntry` clears the flag the moment an
  // entry is added, so a flag standing beside live entries is stale and decides nothing here.
  if (entries.length === 0) return { ...common, status: common.isNihil ? 'complete' : 'not_started' };

  const statuses = entries.map((entry) => String(entry.row.status));
  const hasUnfinished = statuses.some((status) => status === 'draft' || status === 'returned');
  const hasError = entries.some(
    (entry) =>
      (entry.row.status === 'submitted' || entry.row.status === 'verified') && entry.violations.some((violation) => violation.severity === 'error'),
  );
  const requiredPresent = await hasRequiredData(tx, definition, entries, args.period);

  if (!requiredPresent || hasUnfinished || hasError) return { ...common, status: 'incomplete' };
  if (statuses.includes('submitted')) return { ...common, status: 'awaiting_verification' };
  return { ...common, status: 'complete' };
}

/**
 * PRD §4.6's "required data per input type": E and D need an entry, Y one per required year, S
 * its single record, M a mapping in each of its matrices. Which years and which matrices come
 * from `EntityConfig`, never from the table code.
 */
async function hasRequiredData(
  tx: typeof db | Tx,
  definition: LkpsTableDefinition,
  entries: TableRuleResult[],
  period: ResolvedPeriod,
): Promise<boolean> {
  const config = getEntityConfig(definition.entityType);

  if (definition.inputType === 'Y') {
    const present = new Set(entries.map((entry) => yearIdOf(entry.row)).filter(Boolean));
    return getPeriodYearIds(period, config.yearRange).every((yearId) => present.has(yearId));
  }

  if (definition.inputType === 'M') {
    const parentIds = entries.map((entry) => entry.id);
    for (const child of config.childTables ?? []) {
      const columns = Object.values(getTableColumns(child.table)) as AnyColumn[];
      const fk = columns.find((column) => column.name === child.fk);
      if (!fk) return false;

      const [row] = await tx
        .select({ total: count() })
        .from(child.table)
        .where(inArray(fk, parentIds));
      if ((row?.total ?? 0) === 0) return false;
    }
    return true;
  }

  // E, D and S: the entries are the requirement, and there is at least one by now.
  return true;
}

/** A year record keeps its year in `academic_year_id`, or in `cohort_year_id` when the record is a cohort. */
function yearIdOf(row: Record<string, unknown>): string | undefined {
  const yearId = row.academicYearId ?? row.cohortYearId;
  return typeof yearId === 'string' ? yearId : undefined;
}

async function loadFlag(tx: typeof db | Tx, periodId: string, tableCode: string): Promise<{ isNihil: boolean; note: string | null } | null> {
  const [row] = await tx
    .select({ isNihil: periodTableFlagTable.isNihil, note: periodTableFlagTable.note })
    .from(periodTableFlagTable)
    .where(and(eq(periodTableFlagTable.periodId, periodId), eq(periodTableFlagTable.tableCode, tableCode)))
    .limit(1);
  return row ?? null;
}
