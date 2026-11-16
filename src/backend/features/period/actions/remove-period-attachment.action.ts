'use server';

import { and, eq } from 'drizzle-orm';
import { removePeriodAttachmentSchema } from '@shared/schemas/period/remove-period-attachment.schema';
import type { ActionResult } from '@shared/types/action-result.type';
import { requireActorCapability } from '../../../auth/require-actor-capability';
import { runAction } from '../../../shared/run-action';
import { withActor } from '../../../shared/with-actor';
import { getCurrentProdiId } from '../../../shared/get-current-prodi-id';
import { periodAttachmentTable } from '../../../db/tables/period-attachment.table';
import { assertPeriodOpen } from '../lib/assert-period-open';

/** Detaches the file from the period. The file itself stays in the library (FR-10.10). */
export async function removePeriodAttachmentAction(input: unknown): Promise<ActionResult<void>> {
  return runAction(async () => {
    const actor = await requireActorCapability('entries.manage_all');
    const prodiId = await getCurrentProdiId();
    const data = removePeriodAttachmentSchema.parse(input);

    await withActor(actor.id, async (tx) => {
      const period = await assertPeriodOpen(tx, prodiId);
      await tx.delete(periodAttachmentTable).where(and(eq(periodAttachmentTable.periodId, period.id), eq(periodAttachmentTable.kind, data.kind)));
    });
  });
}
