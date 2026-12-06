import type { EntityType } from '@shared/types/entity-type.type';
import type { ResolvedPeriod } from '@shared/types/period.type';
import type { RuleViolation } from '@shared/types/action-result.type';
import type { db } from '../../db/client';
import { getTableDefinition } from '../registry/get-table-definition';
import { listPeriodEntries } from '../workflow/list-period-entries';
import { runEntryRulesForRows } from './run-entry-rules-for-rows';

type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];

/** One entry's result. `row` comes back so a caller can build its summary or read its status. */
export type TableRuleResult = {
  entityType: EntityType;
  id: string;
  row: Record<string, unknown>;
  violations: RuleViolation[];
};

type RunTableRulesArgs = {
  tableCode: string;
  prodiId: string;
  period: ResolvedPeriod;
  /** The entries to check, when the caller has already loaded them (`computeAllTableStatuses`). */
  entries?: Record<string, unknown>[];
};

/**
 * Every entry of one official table, each with its violations — "Periksa Semua" (FR-11.4) and
 * the validation half of table status. The actual per-row work (evidence, settings, rule
 * running) is `runEntryRulesForRows`, which takes `entityType` directly rather than a table code —
 * this function's own job is just resolving that `entityType` (and the row list, when the
 * caller has not already loaded one) from `tableCode`.
 */
export async function runTableRules(tx: typeof db | Tx, args: RunTableRulesArgs): Promise<TableRuleResult[]> {
  const definition = getTableDefinition(args.tableCode);
  const entityType = definition.entityType;

  const rows =
    args.entries ??
    (await listPeriodEntries(tx, { prodiId: args.prodiId, period: args.period, entityType, rowFilter: definition.rowFilter }));

  return runEntryRulesForRows(tx, { prodiId: args.prodiId, period: args.period, entityType, entries: rows });
}
