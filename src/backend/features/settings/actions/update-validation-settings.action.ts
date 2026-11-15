'use server';

import { validationSettingsSchema } from '@shared/schemas/settings/validation-settings.schema';
import type { ActionResult } from '@shared/types/action-result.type';
import { requireActorCapability } from '../../../auth/require-actor-capability';
import { runAction } from '../../../shared/run-action';
import { withActor } from '../../../shared/with-actor';
import { getCurrentProdiId } from '../../../shared/get-current-prodi-id';
import { prodiSettingTable } from '../../../db/tables/prodi-setting.table';

export async function updateValidationSettingsAction(input: unknown): Promise<ActionResult<void>> {
  return runAction(async () => {
    const actor = await requireActorCapability('settings.validation');
    const data = validationSettingsSchema.parse(input);
    const prodiId = await getCurrentProdiId();

    await withActor(actor.id, async (tx) => {
      await tx
        .insert(prodiSettingTable)
        .values({ prodiId, key: 'ewmp_sks_range', value: { min: data.min, max: data.max }, updatedBy: actor.id })
        .onConflictDoUpdate({
          target: [prodiSettingTable.prodiId, prodiSettingTable.key],
          set: { value: { min: data.min, max: data.max }, updatedBy: actor.id, updatedAt: new Date() },
        });
    });
  });
}
