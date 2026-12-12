import { cache } from 'react';
import type { EntityType } from '@shared/types/entity-type.type';
import type { ResolvedPeriod } from '@shared/types/period.type';
import type { db } from '../../db/client';
import { runEntryRulesForRows } from '../validation/run-entry-rules-for-rows';
import type { TableRuleResult } from '../validation/run-table-rules';
import { entityRegistry } from './entity-registry';
import { listPeriodEntries } from './list-period-entries';

type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];

type LoadAllEntryResultsArgs = { prodiId: string; period: ResolvedPeriod };

/**
 * Every registered entity type's rows, each with its violations, in one pass — extracted from
 * `computeAllTableStatuses` (TRD §13.5) because the dashboard's KPI counts (`getDashboardKpis
 * Query`) need exactly this same per-row data (`row.status`, `violations` with `ruleId`/
 * `severity`), and computing it twice would double every entity's rule-running cost on the one
 * page load that most needs to stay fast (the phase file's own NFR note).
 *
 * Loops `entityRegistry` (every workflow entity, the three Identitas ones included), not
 * `lkpsTableRegistry` (only the 31 numbered tables) — the same choice
 * `list-verification-queue.query.ts` already made, confirmed by reading it, because a
 * dashboard-wide "submitted entries" count (PRD FR-17.1) has to match what the Verifikasi queue
 * itself counts, Identitas included. `computeAllTableStatuses` only ever looks up the 31 entity
 * types it cares about from the returned map, so the extra entries already here cost it nothing.
 *
 * Calls `runEntryRulesForRows` directly with each loop's own `entityType`, not `runTableRules`
 * with a borrowed table code: the three Identitas entities have no code at all
 * (`tableCodes: () => []`), and `runTableRules` derives `entityType` *from* the table code
 * (`getTableDefinition(code).entityType`) — a borrowed code would silently check Identitas rows
 * against a different entity's rules. `runEntryRulesForRows` needs no table code because it takes
 * `entityType` as its own argument.
 *
 * Wrapped in React's `cache()`, the same per-request memoisation `getCurrentProdiId`/
 * `getActivePeriodQuery` already use, so `DashboardScreen`'s own `Promise.all` of
 * `getDashboardKpisQuery`/`getCriterionCompletenessQuery`/`getMyTasksQuery` — each of which reads
 * this map — computes every entity's rules exactly once per page load, not three times. Correct
 * only because every current caller passes the plain `db` singleton and the already-cached
 * `getActivePeriodQuery()`'s own `period` object, so `cache()`'s reference-equality check actually
 * hits. **Do not call this from inside a write-path transaction** (a future Phase 17 submission
 * check, say) without re-checking this note first — `cache()` is scoped to one React render, not
 * one request, and its behaviour outside a Server Component render path (e.g. inside a Server
 * Action) is not the same guarantee. The entity loads below also run concurrently, which only
 * works on the pool: two concurrent queries on one transaction client collide on the same pg
 * connection. The write path has its own sequential copy for that reason
 * (`compute-period-submission-check.ts`).
 */
export const loadAllEntryResults = cache(async (tx: typeof db | Tx, args: LoadAllEntryResultsArgs): Promise<Map<EntityType, TableRuleResult[]>> => {
  // One entity at a time was the dashboard's whole cost at reference volume: around 25 sequential
  // round trips, each a sub-millisecond query (Phase 18's EXPLAIN ANALYZE evidence), so the page
  // spent its time waiting rather than querying. The entities are independent reads, so they run
  // together on the pool instead.
  const entityTypes = [...new Set(entityRegistry.map((config) => config.entityType))];
  const results = await Promise.all(
    entityTypes.map(async (entityType) => {
      const rows = await listPeriodEntries(tx, { prodiId: args.prodiId, period: args.period, entityType });
      return [entityType, await runEntryRulesForRows(tx, { prodiId: args.prodiId, period: args.period, entityType, entries: rows })] as const;
    }),
  );
  return new Map(results);
});
