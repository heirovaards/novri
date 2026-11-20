'use server';

import { tableNihilSchema } from '@shared/schemas/period/table-nihil.schema';
import type { ActionResult } from '@shared/types/action-result.type';
import { requireActorCapability } from '../../../auth/require-actor-capability';
import { periodTableFlagTable } from '../../../db/tables/period-table-flag.table';
import { getTableDefinition } from '../../../lkps/registry/get-table-definition';
import { listPeriodEntries } from '../../../lkps/workflow/list-period-entries';
import { DomainError } from '../../../shared/domain-error';
import { getCurrentProdiId } from '../../../shared/get-current-prodi-id';
import { runAction } from '../../../shared/run-action';
import { withActor } from '../../../shared/with-actor';
import { logAppEvent } from '../../audit/lib/log-app-event';
import { assertPeriodOpen } from '../lib/assert-period-open';

/**
 * Marks one official table "Nihil" — the prodi has nothing to report — or takes the mark off
 * (PRD §4.7, FR-08 AC10, D-19). A Nihil table counts as complete and exports as the single row
 * "Tidak ada data".
 *
 * Only an entry list can be Nihil: input types E and D. A Y, S or M table has a required record
 * or mapping instead, so "nothing to report" is not a state it can be in.
 *
 * The reverse direction — adding an entry to a Nihil table — clears the flag inside `saveEntry`.
 */
export async function setTableNihilAction(input: unknown): Promise<ActionResult<void>> {
  return runAction(async () => {
    const actor = await requireActorCapability('table.nihil');
    const prodiId = await getCurrentProdiId();
    const data = tableNihilSchema.parse(input);

    const definition = getTableDefinition(data.tableCode);
    if (definition.inputType !== 'E' && definition.inputType !== 'D') {
      throw new DomainError('INVALID_INPUT', 'Tabel ini tidak dapat ditandai Nihil.');
    }

    await withActor(actor.id, async (tx) => {
      const period = await assertPeriodOpen(tx, prodiId);

      if (data.isNihil) {
        const entries = await listPeriodEntries(tx, {
          prodiId,
          period,
          entityType: definition.entityType,
          rowFilter: definition.rowFilter,
        });
        if (entries.length > 0) throw new DomainError('CONFLICT', 'Hapus atau pindahkan entri terlebih dahulu.');
      }

      const note = data.note ?? null;
      const [flag] = await tx
        .insert(periodTableFlagTable)
        .values({ periodId: period.id, tableCode: definition.code, isNihil: data.isNihil, note, updatedBy: actor.id })
        .onConflictDoUpdate({
          target: [periodTableFlagTable.periodId, periodTableFlagTable.tableCode],
          set: { isNihil: data.isNihil, note, updatedBy: actor.id, updatedAt: new Date() },
        })
        .returning({ id: periodTableFlagTable.id });

      await logAppEvent(tx, {
        action: data.isNihil ? 'nihil_set' : 'nihil_clear',
        actorUserId: actor.id,
        entityType: 'period_table_flag',
        entityId: flag?.id,
        prodiId,
        meta: { tableCode: definition.code, note },
      });
    });
  });
}
