'use server';

import { scoringWeightsSchema } from '@shared/schemas/settings/scoring-weights.schema';
import type { ActionResult } from '@shared/types/action-result.type';
import { requireActorCapability } from '../../../auth/require-actor-capability';
import { prodiSettingTable } from '../../../db/tables/prodi-setting.table';
import { getCurrentProdiId } from '../../../shared/get-current-prodi-id';
import { runAction } from '../../../shared/run-action';
import { withActor } from '../../../shared/with-actor';

export async function updateScoringWeightsAction(input: unknown): Promise<ActionResult<void>> {
  return runAction(async () => {
    const actor = await requireActorCapability('settings.validation');
    const data = scoringWeightsSchema.parse(input);
    const prodiId = await getCurrentProdiId();

    await withActor(actor.id, async (tx) => {
      await tx
        .insert(prodiSettingTable)
        .values({ prodiId, key: 'accreditation_scoring_weights', value: data, updatedBy: actor.id })
        .onConflictDoUpdate({
          target: [prodiSettingTable.prodiId, prodiSettingTable.key],
          set: { value: data, updatedBy: actor.id, updatedAt: new Date() },
        });
    });
  });
}
