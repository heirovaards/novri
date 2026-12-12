'use server';

import { notificationSettingsSchema, type NotificationSettings } from '@shared/schemas/notifications/notification-settings.schema';
import type { ActionResult } from '@shared/types/action-result.type';
import { requireActorCapability } from '../../../auth/require-actor-capability';
import { prodiSettingTable } from '../../../db/tables/prodi-setting.table';
import { getCurrentProdiId } from '../../../shared/get-current-prodi-id';
import { runAction } from '../../../shared/run-action';
import { withActor } from '../../../shared/with-actor';

export async function updateNotificationSettingsAction(input: unknown): Promise<ActionResult<NotificationSettings>> {
  return runAction(async () => {
    const actor = await requireActorCapability('settings.validation');
    const data = notificationSettingsSchema.parse(input);
    const prodiId = await getCurrentProdiId();

    await withActor(actor.id, async (tx) => {
      await tx
        .insert(prodiSettingTable)
        .values({ prodiId, key: 'notification_delivery', value: data, updatedBy: actor.id })
        .onConflictDoUpdate({
          target: [prodiSettingTable.prodiId, prodiSettingTable.key],
          set: { value: data, updatedBy: actor.id, updatedAt: new Date() },
        });
    });

    return data;
  });
}
