'use server';

import { and, eq, inArray } from 'drizzle-orm';
import { cpmkMataKuliahSchema } from '@shared/schemas/kriteria-2/cpmk-mata-kuliah.schema';
import { canPerform } from '@shared/permissions/can-perform';
import type { ActionResult } from '@shared/types/action-result.type';
import { requireActor } from '../../../auth/require-actor';
import { assertPeriodOpen } from '../../period/lib/assert-period-open';
import { runAction } from '../../../shared/run-action';
import { DomainError } from '../../../shared/domain-error';
import { withActor } from '../../../shared/with-actor';
import { cpmkMkTable } from '../../../db/tables/cpmk-mk.table';
import { revalidateTablePaths } from '../../../lkps/workflow/revalidate-table-paths';
import { assertMataKuliahPengampu } from '../lib/assert-mata-kuliah-pengampu';
import { touchKurikulumPemetaan } from '../lib/touch-kurikulum-pemetaan';
import type { TouchKurikulumPemetaanResult } from '../lib/touch-kurikulum-pemetaan';

/**
 * PRD §8.16's editor write: replaces one CPMK's `cpmk_mk` row set in full. Not a `saveEntry`
 * write — `cpmk_mk` carries no fields of its own — so this is its own small `withActor`
 * transaction, the same shape the PRD's design decisions fix for every 2.B.1/2.B.3 cell write:
 * `assertPeriodOpen` → permission → the join-row write → `touchKurikulumPemetaan` →
 * `revalidateTablePaths`.
 *
 * A `curriculum.edit_own`-only caller (a Dosen) may only change *their own* courses' membership.
 * Adding a course outside that scope is a real violation and throws (`assertMataKuliahPengampu`);
 * a course missing from the request that is *not* the caller's own is never a violation — the
 * caller simply has no say over it — so it is silently preserved rather than removed or
 * rejected. This is what keeps a stale or incomplete client read from ever silently dropping
 * another Dosen's course from the mapping.
 */
export async function setCpmkMataKuliahAction(input: unknown): Promise<ActionResult<TouchKurikulumPemetaanResult>> {
  return runAction(async () => {
    const actor = await requireActor();
    const data = cpmkMataKuliahSchema.parse(input);

    const canManageAll = canPerform(actor, 'entries.manage_all');
    if (!canManageAll && !canPerform(actor, 'curriculum.edit_own')) {
      throw new DomainError('FORBIDDEN', 'Hanya pengampu mata kuliah ini yang dapat mengubah.');
    }

    return withActor(actor.id, async (tx) => {
      await assertPeriodOpen(tx, actor.prodiId);

      const existingRows = await tx.select({ mataKuliahId: cpmkMkTable.mataKuliahId }).from(cpmkMkTable).where(eq(cpmkMkTable.cpmkId, data.cpmkId));
      const existingIds = new Set(existingRows.map((row) => row.mataKuliahId));
      const requestedIds = new Set(data.mataKuliahIds);

      let finalIds: Set<string>;
      if (canManageAll) {
        finalIds = requestedIds;
      } else {
        const toAdd = [...requestedIds].filter((id) => !existingIds.has(id));
        const toRemove = [...existingIds].filter((id) => !requestedIds.has(id));
        for (const id of toAdd) await assertMataKuliahPengampu(tx, actor, id);

        const ownToRemove: string[] = [];
        for (const id of toRemove) {
          try {
            await assertMataKuliahPengampu(tx, actor, id);
            ownToRemove.push(id);
          } catch {
            // Not the caller's own course: preserved, not an error — the caller has no say over it.
          }
        }

        finalIds = new Set(existingIds);
        for (const id of toAdd) finalIds.add(id);
        for (const id of ownToRemove) finalIds.delete(id);
      }

      const toDelete = [...existingIds].filter((id) => !finalIds.has(id));
      const toInsert = [...finalIds].filter((id) => !existingIds.has(id));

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
