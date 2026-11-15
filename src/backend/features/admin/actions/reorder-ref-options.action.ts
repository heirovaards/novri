'use server';

import { z } from 'zod';
import { and, eq } from 'drizzle-orm';
import type { ActionResult } from '@shared/types/action-result.type';
import { requireActorCapability } from '../../../auth/require-actor-capability';
import { runAction } from '../../../shared/run-action';
import { withActor } from '../../../shared/with-actor';
import { refOptionTable } from '../../../db/tables/ref-option.table';

const reorderRefOptionsInputSchema = z.object({ type: z.string(), orderedIds: z.array(z.string().uuid()).min(1) });

export async function reorderRefOptionsAction(input: unknown): Promise<ActionResult<void>> {
  return runAction(async () => {
    const actor = await requireActorCapability('refs.manage');
    const data = reorderRefOptionsInputSchema.parse(input);

    await withActor(actor.id, async (tx) => {
      for (const [index, id] of data.orderedIds.entries()) {
        await tx
          .update(refOptionTable)
          .set({ sort: index })
          .where(and(eq(refOptionTable.id, id), eq(refOptionTable.type, data.type)));
      }
    });
  });
}
