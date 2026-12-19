'use server';

import { notificationPreferenceSchema, type NotificationPreferenceInput } from '@shared/schemas/notifications/notification-preference.schema';
import type { ActionResult } from '@shared/types/action-result.type';
import { requireActorCapability } from '../../../auth/require-actor-capability';
import { notificationPreferenceTable } from '../../../db/tables/notification-preference.table';
import { runAction } from '../../../shared/run-action';
import { withActor } from '../../../shared/with-actor';

export async function updateMyNotificationPreferencesAction(input: unknown): Promise<ActionResult<NotificationPreferenceInput>> {
  return runAction(async () => {
    // Every role holds `dashboard.full` (D-21), and writes are scoped strictly to `actor.id`.
    const actor = await requireActorCapability('dashboard.full');
    const data = notificationPreferenceSchema.parse(input);

    await withActor(actor.id, async (tx) => {
      await tx
        .insert(notificationPreferenceTable)
        .values({
          userId: actor.id,
          emailEnabled: data.emailEnabled,
          pushEnabled: data.pushEnabled,
        })
        .onConflictDoUpdate({
          target: notificationPreferenceTable.userId,
          set: {
            emailEnabled: data.emailEnabled,
            pushEnabled: data.pushEnabled,
            updatedAt: new Date(),
          },
        });
    });

    return data;
  });
}
