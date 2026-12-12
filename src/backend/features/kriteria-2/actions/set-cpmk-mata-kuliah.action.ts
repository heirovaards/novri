'use server';

import { and, eq, inArray } from 'drizzle-orm';
import { cpmkMataKuliahSchema } from '@shared/schemas/kriteria-2/cpmk-mata-kuliah.schema';
import type { ActionResult } from '@shared/types/action-result.type';
import { requireActorCapability } from '../../../auth/require-actor-capability';
import { assertPeriodOpen } from '../../period/lib/assert-period-open';
import { runAction } from '../../../shared/run-action';
import { withActor } from '../../../shared/with-actor';
import { cpmkMkTable } from '../../../db/tables/cpmk-mk.table';
import { revalidateTablePaths } from '../../../lkps/workflow/revalidate-table-paths';
import { touchKurikulumPemetaan } from '../lib/touch-kurikulum-pemetaan';
import type { TouchKurikulumPemetaanResult } from '../lib/touch-kurikulum-pemetaan';

/**
 * PRD §8.16's editor write: replaces one CPMK's `cpmk_mk` row set in full. Not a `saveEntry`
 * write — `cpmk_mk` carries no fields of its own — so this is its own small `withActor`
 * transaction: `assertPeriodOpen` → permission → the join-row write → `touchKurikulumPemetaan` →
 * `revalidateTablePaths`. Under PRD §5 D-21 every role holds `entries.manage_all`.
 */
export async function setCpmkMataKuliahAction(input: unknown): Promise<ActionResult<TouchKurikulumPemetaanResult>> {
  return runAction(async () => {
    const actor = await requireActorCapability('entries.manage_all');
    const data = cpmkMataKuliahSchema.parse(input);

    return withActor(actor.id, async (tx) => {
      await assertPeriodOpen(tx, actor.prodiId);

      const existingRows = await tx.select({ mataKuliahId: cpmkMkTable.mataKuliahId }).from(cpmkMkTable).where(eq(cpmkMkTable.cpmkId, data.cpmkId));
      const existingIds = new Set(existingRows.map((row) => row.mataKuliahId));
      const requestedIds = new Set(data.mataKuliahIds);

      const toDelete = [...existingIds].filter((id) => !requestedIds.has(id));
      const toInsert = [...requestedIds].filter((id) => !existingIds.has(id));

      if (toDelete.length > 0) {
        await tx.delete(cpmkMkTable).where(and(eq(cpmkMkTable.cpmkId, data.cpmkId), inArray(cpmkMkTable.mataKuliahId, toDelete)));
      }
      if (toInsert.length > 0) {
        await tx.insert(cpmkMkTable).values(toInsert.map((mataKuliahId) => ({ cpmkId: data.cpmkId, mataKuliahId })));
      }

      const result = await touchKurikulumPemetaan(tx, actor);
      revalidateTablePaths('kurikulum_pemetaan', result);
      return result;
    });
  });
}
