'use server';

import { pushSubscriptionSchema } from '@shared/schemas/notifications/push-subscription.schema';
import type { ActionResult } from '@shared/types/action-result.type';
import { requireActorCapability } from '../../../auth/require-actor-capability';
import { pushSubscriptionTable } from '../../../db/tables/push-subscription.table';
import { DomainError } from '../../../shared/domain-error';
import { runAction } from '../../../shared/run-action';
import { withActor } from '../../../shared/with-actor';

export async function savePushSubscriptionAction(input: unknown): Promise<ActionResult<{ id: string; endpoint: string }>> {
  return runAction(async () => {
    // Every role holds `dashboard.full` (D-21), and subscriptions bind strictly to `actor.id`.
    const actor = await requireActorCapability('dashboard.full');
    const data = pushSubscriptionSchema.parse(input);

    return withActor(actor.id, async (tx) => {
      const [saved] = await tx
        .insert(pushSubscriptionTable)
        .values({
          userId: actor.id,
          endpoint: data.endpoint,
          p256dh: data.keys.p256dh,
          auth: data.keys.auth,
          userAgent: data.userAgent ?? null,
        })
        .onConflictDoUpdate({
          target: pushSubscriptionTable.endpoint,
          set: {
            userId: actor.id,
            p256dh: data.keys.p256dh,
            auth: data.keys.auth,
            userAgent: data.userAgent ?? null,
            updatedAt: new Date(),
          },
        })
        .returning({ id: pushSubscriptionTable.id, endpoint: pushSubscriptionTable.endpoint });

      if (!saved) throw new DomainError('UNEXPECTED', 'Langganan notifikasi gagal disimpan.');
      return saved;
    });
  });
}
