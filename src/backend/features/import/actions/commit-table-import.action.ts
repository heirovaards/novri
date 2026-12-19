'use server';

import { and, eq } from 'drizzle-orm';
import { commitImportSchema } from '@shared/schemas/import/commit-import.schema';
import type { ActionResult } from '@shared/types/action-result.type';
import type { TableImportCommitResult } from '@shared/types/table-import.type';
import { requireActorCapability } from '../../../auth/require-actor-capability';
import { importJobTable } from '../../../db/tables/import-job.table';
import { periodTableFlagTable } from '../../../db/tables/period-table-flag.table';
import { DomainError } from '../../../shared/domain-error';
import { getCurrentProdiId } from '../../../shared/get-current-prodi-id';
import { runAction } from '../../../shared/run-action';
import { withActor } from '../../../shared/with-actor';
import { logAppEvent } from '../../audit/lib/log-app-event';
import { assertPeriodOpen } from '../../period/lib/assert-period-open';
import { loadImportJob } from '../lib/load-import-job';
import { loadTableImportContext } from '../lib/load-table-import-context';
import { tableImportRegistry } from '../lib/table-import-registry';

export async function commitTableImportAction(input: unknown): Promise<ActionResult<TableImportCommitResult>> {
  return runAction(async () => {
    const actor = await requireActorCapability('import.run');
    const data = commitImportSchema.parse(input);
    const prodiId = await getCurrentProdiId();

    const job = await loadImportJob(data.jobId, { prodiId, createdBy: actor.id });
    const spec = tableImportRegistry.get(job.entity);
    if (!spec) throw new DomainError('INVALID_INPUT', 'Berkas impor tidak sesuai dengan tabel yang terdaftar.');

    let inserted = 0;
    let updated = 0;
    let skipped = 0;

    await withActor(actor.id, async (tx) => {
      const period = spec.requiresOpenPeriod ? await assertPeriodOpen(tx, prodiId) : undefined;
      const ctx = await loadTableImportContext(prodiId, { ...(period !== undefined ? { period } : {}), dbClient: tx });

      for (const row of job.rows) {
        if (row.result.outcome === 'error') {
          skipped++;
          continue;
        }
        if (row.result.outcome === 'duplicate' && !data.updateExisting) {
          skipped++;
          continue;
        }

        const outcome = await spec.commitRow(tx, actor, row, ctx, data.updateExisting);
        if (outcome === 'inserted') inserted++;
        else if (outcome === 'updated') updated++;
        else skipped++;
      }

      const counts: TableImportCommitResult = { inserted, updated, skipped };
      if (spec.afterCommit) {
        await spec.afterCommit(tx, actor, ctx, counts);
      }

      if (period && spec.tableCodes && spec.tableCodes.length > 0 && inserted + updated > 0) {
        for (const tableCode of spec.tableCodes) {
          const [cleared] = await tx
            .update(periodTableFlagTable)
            .set({ isNihil: false, updatedBy: actor.id, updatedAt: new Date() })
            .where(and(eq(periodTableFlagTable.periodId, period.id), eq(periodTableFlagTable.tableCode, tableCode), eq(periodTableFlagTable.isNihil, true)))
            .returning({ id: periodTableFlagTable.id });
          if (cleared) {
            await logAppEvent(tx, {
              action: 'nihil_clear',
              actorUserId: actor.id,
              entityType: 'period_table_flag',
              entityId: cleared.id,
              prodiId,
              meta: { tableCode, reason: 'import_added' },
            });
          }
        }
      }

      await tx.delete(importJobTable).where(eq(importJobTable.id, job.id));
      await logAppEvent(tx, {
        action: 'import',
        actorUserId: actor.id,
        entityType: spec.entityType,
        prodiId,
        meta: { key: spec.key, inserted, updated, skipped },
      });
    });

    return { inserted, updated, skipped };
  });
}
