'use server';

import { and } from 'drizzle-orm';
import { z } from 'zod';
import type { RuleViolation, ActionResult } from '@shared/types/action-result.type';
import type { EntityType } from '@shared/types/entity-type.type';
import { requireActorCapability } from '../../../auth/require-actor-capability';
import { runAction } from '../../../shared/run-action';
import { withActor } from '../../../shared/with-actor';
import { getCurrentProdiId } from '../../../shared/get-current-prodi-id';
import { getTableDefinition } from '../../../lkps/registry/get-table-definition';
import { getEntityConfig } from '../../../lkps/workflow/get-entity-config';
import { listPeriodEntries } from '../../../lkps/workflow/list-period-entries';
import { buildOwnershipFilter } from '../../../lkps/workflow/build-ownership-filter';
import { buildSummaryCtx } from '../../../lkps/workflow/build-summary-ctx';
import { runTableRules } from '../../../lkps/validation/run-table-rules';
import { assertPeriodOpen } from '../../period/lib/assert-period-open';

const checkTableEntriesSchema = z.object({ tableCode: z.string().min(1) });

export type CheckedEntry = { entityType: EntityType; id: string; summary: string; violations: RuleViolation[] };

/**
 * "Periksa Semua" (FR-11.4): re-runs every rule over every entry of one official table and
 * reports the problems per entry.
 *
 * Read-only, but an action rather than a query because a button triggers it. It logs no app
 * event: `audit_action` has no value for a check, and a read that changed nothing has nothing to
 * record.
 *
 * `assertPeriodOpen` applies here as it does to every other action in this feature, so "Periksa
 * Semua" is unavailable once a period is locked. A locked period is read-only and its entries
 * were checked on the way in, so there is nothing to act on from the result.
 *
 * The rows are loaded here rather than inside `runTableRules` so the ownership filter reaches the
 * database: a DTPR checking a DTPR-owned table sees their own rows and no one else's (PRD §3.3).
 */
export async function checkTableEntriesAction(input: unknown): Promise<ActionResult<{ entries: CheckedEntry[] }>> {
  return runAction(async () => {
    const actor = await requireActorCapability('entries.manage_own');
    const prodiId = await getCurrentProdiId();
    const { tableCode } = checkTableEntriesSchema.parse(input);
    const definition = getTableDefinition(tableCode);
    const config = getEntityConfig(definition.entityType);

    return withActor(actor.id, async (tx) => {
      const period = await assertPeriodOpen(tx, prodiId);

      const entries = await listPeriodEntries(tx, {
        prodiId,
        period,
        entityType: definition.entityType,
        rowFilter: and(definition.rowFilter, buildOwnershipFilter(actor, config)),
      });

      const results = await runTableRules(tx, { tableCode, prodiId, period, entries });
      const summaryCtx = await buildSummaryCtx(tx, config, entries, period);

      return {
        entries: results.map((result) => ({
          entityType: result.entityType,
          id: result.id,
          summary: config.summary(result.row, summaryCtx.get(result.id) ?? { dosenNama: null, yearLabel: null, refLabel: null }),
          violations: result.violations,
        })),
      };
    });
  });
}
