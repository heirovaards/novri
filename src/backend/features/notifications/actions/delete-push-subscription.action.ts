'use server';

import { and, eq } from 'drizzle-orm';
import { z } from 'zod';
import '@shared/schemas/common/zod-error-map-id';
import type { ActionResult } from '@shared/types/action-result.type';
import { requireActorCapability } from '../../../auth/require-actor-capability';
import { pushSubscriptionTable } from '../../../db/tables/push-subscription.table';
import { runAction } from '../../../shared/run-action';
import { withActor } from '../../../shared/with-actor';

const deletePushSubscriptionInputSchema = z.object({
  endpoint: z.string().url().max(2048),
});

export async function deletePushSubscriptionAction(input: unknown): Promise<ActionResult<void>> {
  return runAction(async () => {
    const actor = await requireActorCapability('dashboard.full');
    const data = deletePushSubscriptionInputSchema.parse(input);

    await withActor(actor.id, async (tx) => {
      await tx
        .delete(pushSubscriptionTable)
        .where(and(eq(pushSubscriptionTable.userId, actor.id), eq(pushSubscriptionTable.endpoint, data.endpoint)));
    });
  });
}
