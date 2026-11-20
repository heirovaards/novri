import { eq } from 'drizzle-orm';
import type { EntityType } from '@shared/types/entity-type.type';
import type { ResolvedPeriod } from '@shared/types/period.type';
import type { db } from '../../db/client';
import { periodTableFlagTable } from '../../db/tables/period-table-flag.table';
import { lkpsTableRegistry } from '../registry/lkps-table-registry';
import { runTableRules } from '../validation/run-table-rules';
import type { TableRuleResult } from '../validation/run-table-rules';
import { computeTableStatus } from './compute-table-status';
import type { TableStatusResult } from './compute-table-status';
import { getEntityConfig } from './get-entity-config';
import { listPeriodEntries } from './list-period-entries';

type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];

type ComputeAllTableStatusesArgs = { prodiId: string; period: ResolvedPeriod };

/**
 * All 31 statuses for the dashboard, the export overview and the submission check (TRD §13.5).
 *
 * Grouped by entity rather than by table: an entity's rows are loaded once and its rules run
 * once, then each table takes the rows it owns through `EntityConfig.tableCodes(row)` — the JS
 * direction of the same split `LkpsTableDefinition.rowFilter` expresses in SQL. Without that,
 * `dana` would be read twice and `prasarana` three times.
 */
export async function computeAllTableStatuses(tx: typeof db | Tx, args: ComputeAllTableStatusesArgs): Promise<Record<string, TableStatusResult>> {
  const flags = await loadFlags(tx, args.period.id);

  const resultsByEntity = new Map<EntityType, TableRuleResult[]>();
  for (const entityType of new Set(lkpsTableRegistry.map((definition) => definition.entityType))) {
    const rows = await listPeriodEntries(tx, { prodiId: args.prodiId, period: args.period, entityType });
    // Any of the entity's table codes resolves to the same entity, and `entries` skips the
    // per-table load, so the rules see each row exactly once.
    const anyCode = lkpsTableRegistry.find((definition) => definition.entityType === entityType)!.code;
    resultsByEntity.set(entityType, await runTableRules(tx, { tableCode: anyCode, prodiId: args.prodiId, period: args.period, entries: rows }));
  }

  const statuses: Record<string, TableStatusResult> = {};
  for (const definition of lkpsTableRegistry) {
    const config = getEntityConfig(definition.entityType);
    const entries = (resultsByEntity.get(definition.entityType) ?? []).filter((entry) => config.tableCodes(entry.row).includes(definition.code));

    statuses[definition.code] = await computeTableStatus(tx, {
      tableCode: definition.code,
      prodiId: args.prodiId,
      period: args.period,
      entries,
      flag: flags.get(definition.code) ?? null,
    });
  }
  return statuses;
}

async function loadFlags(tx: typeof db | Tx, periodId: string): Promise<Map<string, { isNihil: boolean; note: string | null }>> {
  const rows = await tx
    .select({ tableCode: periodTableFlagTable.tableCode, isNihil: periodTableFlagTable.isNihil, note: periodTableFlagTable.note })
    .from(periodTableFlagTable)
    .where(eq(periodTableFlagTable.periodId, periodId));

  return new Map(rows.map((row) => [row.tableCode, { isNihil: row.isNihil, note: row.note }]));
}
