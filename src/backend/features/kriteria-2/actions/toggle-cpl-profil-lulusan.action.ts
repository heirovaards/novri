'use server';

import { and, eq } from 'drizzle-orm';
import { cplProfilLulusanToggleSchema } from '@shared/schemas/kriteria-2/cpl-profil-lulusan-toggle.schema';
import type { ActionResult } from '@shared/types/action-result.type';
import { requireActorCapability } from '../../../auth/require-actor-capability';
import { cplPlTable } from '../../../db/tables/cpl-pl.table';
import { runAction } from '../../../shared/run-action';
import { withActor } from '../../../shared/with-actor';
import { assertPeriodOpen } from '../../period/lib/assert-period-open';
import { touchKurikulumPemetaan } from '../lib/touch-kurikulum-pemetaan';
import { revalidateTablePaths } from '../../../lkps/workflow/revalidate-table-paths';

export type ToggleCplProfilLulusanResult = { checked: boolean };

/**
 * Tabel 2.B.2's cell toggle (PRD §8.15): `entries.manage_all` only, no Dosen/`curriculum.edit_own`
 * access at all, unlike 2.B.1/2.B.3. The `cpl_pl` join row carries no value column — presence is
 * the mapping — so this is an insert-or-delete, never a `saveEntry` call (PRD's "a cell toggle
 * never goes through `saveEntry`" design decision).
 */
export async function toggleCplProfilLulusanAction(input: unknown): Promise<ActionResult<ToggleCplProfilLulusanResult>> {
  return runAction(async () => {
    const actor = await requireActorCapability('entries.manage_all');
    const data = cplProfilLulusanToggleSchema.parse(input);

    return withActor(actor.id, async (tx) => {
      await assertPeriodOpen(tx, actor.prodiId);

      if (data.checked) {
        await tx
          .insert(cplPlTable)
          .values({ cplId: data.cplId, profilLulusanId: data.profilLulusanId })
          .onConflictDoNothing({ target: [cplPlTable.cplId, cplPlTable.profilLulusanId] });
      } else {
        await tx.delete(cplPlTable).where(and(eq(cplPlTable.cplId, data.cplId), eq(cplPlTable.profilLulusanId, data.profilLulusanId)));
      }

      const result = await touchKurikulumPemetaan(tx, actor);
      revalidateTablePaths('kurikulum_pemetaan', result);

      return { checked: data.checked };
    });
  });
}
