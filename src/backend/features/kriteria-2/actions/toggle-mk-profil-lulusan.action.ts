'use server';

import { and, eq } from 'drizzle-orm';
import { mkProfilLulusanToggleSchema } from '@shared/schemas/kriteria-2/mk-profil-lulusan-toggle.schema';
import type { ActionResult } from '@shared/types/action-result.type';
import { requireActor } from '../../../auth/require-actor';
import { runAction } from '../../../shared/run-action';
import { withActor } from '../../../shared/with-actor';
import { mkPlTable } from '../../../db/tables/mk-pl.table';
import { assertPeriodOpen } from '../../period/lib/assert-period-open';
import { assertMataKuliahPengampu } from '../lib/assert-mata-kuliah-pengampu';
import { touchKurikulumPemetaan } from '../lib/touch-kurikulum-pemetaan';
import { revalidateTablePaths } from '../../../lkps/workflow/revalidate-table-paths';

export type ToggleMkProfilLulusanResult = { mapped: boolean };

/**
 * One 2.B.1 cell (PRD §8.14). `mk_pl` has no value column, so "saving a cell" is an
 * insert-or-delete of this join row, never a `saveEntry` field write.
 * `assertMataKuliahPengampu` is the whole permission check — it already passes any
 * `entries.manage_all` caller and otherwise requires `curriculum.edit_own` plus pengampu.
 */
export async function toggleMkProfilLulusanAction(input: unknown): Promise<ActionResult<ToggleMkProfilLulusanResult>> {
  return runAction(async () => {
    const actor = await requireActor();
    const data = mkProfilLulusanToggleSchema.parse(input);

    return withActor(actor.id, async (tx) => {
      await assertPeriodOpen(tx, actor.prodiId);
      await assertMataKuliahPengampu(tx, actor, data.mataKuliahId);

      if (data.mapped) {
        await tx.insert(mkPlTable).values({ mataKuliahId: data.mataKuliahId, profilLulusanId: data.profilLulusanId }).onConflictDoNothing();
      } else {
        await tx.delete(mkPlTable).where(and(eq(mkPlTable.mataKuliahId, data.mataKuliahId), eq(mkPlTable.profilLulusanId, data.profilLulusanId)));
      }

      const result = await touchKurikulumPemetaan(tx, actor);
      revalidateTablePaths('kurikulum_pemetaan', result);

      return { mapped: data.mapped };
    });
  });
}
