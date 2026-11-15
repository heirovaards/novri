'use server';

import { z } from 'zod';
import { eq } from 'drizzle-orm';
import type { ActionResult } from '@shared/types/action-result.type';
import { requireActorCapability } from '../../../auth/require-actor-capability';
import { runAction } from '../../../shared/run-action';
import { withActor } from '../../../shared/with-actor';
import { refOptionTable } from '../../../db/tables/ref-option.table';

const setRefOptionActiveInputSchema = z.object({ id: z.string().uuid(), active: z.boolean() });

export async function setRefOptionActiveAction(input: unknown): Promise<ActionResult<void>> {
  return runAction(async () => {
    const actor = await requireActorCapability('refs.manage');
    const data = setRefOptionActiveInputSchema.parse(input);

    await withActor(actor.id, async (tx) => {
      await tx.update(refOptionTable).set({ active: data.active }).where(eq(refOptionTable.id, data.id));
    });
  });
}
