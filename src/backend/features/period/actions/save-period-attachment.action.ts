'use server';

import { and, eq } from 'drizzle-orm';
import { periodAttachmentSchema } from '@shared/schemas/period/period-attachment.schema';
import type { ActionResult } from '@shared/types/action-result.type';
import { requireActorCapability } from '../../../auth/require-actor-capability';
import { runAction } from '../../../shared/run-action';
import { withActor } from '../../../shared/with-actor';
import { DomainError } from '../../../shared/domain-error';
import { getCurrentProdiId } from '../../../shared/get-current-prodi-id';
import { fileTable } from '../../../db/tables/file.table';
import { periodAttachmentTable } from '../../../db/tables/period-attachment.table';
import { assertPeriodOpen } from '../lib/assert-period-open';

/** One file per (period, kind): saving replaces whatever was attached before. */
export async function savePeriodAttachmentAction(input: unknown): Promise<ActionResult<void>> {
  return runAction(async () => {
    const actor = await requireActorCapability('entries.manage_all');
    const prodiId = await getCurrentProdiId();
    const data = periodAttachmentSchema.parse(input);

    await withActor(actor.id, async (tx) => {
      const period = await assertPeriodOpen(tx, prodiId);

      const [file] = await tx
        .select({ id: fileTable.id })
        .from(fileTable)
        .where(and(eq(fileTable.id, data.fileId), eq(fileTable.prodiId, prodiId)))
        .limit(1);
      if (!file) throw new DomainError('NOT_FOUND', 'Berkas tidak ditemukan.');

      await tx.delete(periodAttachmentTable).where(and(eq(periodAttachmentTable.periodId, period.id), eq(periodAttachmentTable.kind, data.kind)));
      await tx.insert(periodAttachmentTable).values({ periodId: period.id, kind: data.kind, fileId: data.fileId, createdBy: actor.id });
    });
  });
}
