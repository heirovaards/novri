'use server';

import { eq } from 'drizzle-orm';
import { canPerform } from '@shared/permissions/can-perform';
import type { ActionResult } from '@shared/types/action-result.type';
import { deleteUnlinkedFileSchema } from '@shared/schemas/evidence/delete-unlinked-file.schema';
import { requireActor } from '../../../auth/require-actor';
import { runAction } from '../../../shared/run-action';
import { withActor } from '../../../shared/with-actor';
import { DomainError } from '../../../shared/domain-error';
import { getCurrentProdiId } from '../../../shared/get-current-prodi-id';
import { db } from '../../../db/client';
import { fileTable } from '../../../db/tables/file.table';
import { evidenceLinkTable } from '../../../db/tables/evidence-link.table';
import { periodAttachmentTable } from '../../../db/tables/period-attachment.table';
import { periodSnapshotTable } from '../../../db/tables/period-snapshot.table';
import { getStorage } from '../../../storage/get-storage';

export async function deleteUnlinkedFileAction(input: unknown): Promise<ActionResult<void>> {
  return runAction(async () => {
    const actor = await requireActor();
    const prodiId = await getCurrentProdiId();
    const { fileId } = deleteUnlinkedFileSchema.parse(input);

    const [file] = await db.select().from(fileTable).where(eq(fileTable.id, fileId)).limit(1);
    if (!file || file.prodiId !== prodiId) throw new DomainError('NOT_FOUND', 'Berkas tidak ditemukan.');

    const isUploader = file.uploadedBy === actor.id;
    if (!isUploader && !canPerform(actor, 'evidence.view_all')) {
      throw new DomainError('FORBIDDEN', 'Anda tidak memiliki akses untuk menghapus berkas ini.');
    }

    const [link] = await db.select({ id: evidenceLinkTable.id }).from(evidenceLinkTable).where(eq(evidenceLinkTable.fileId, fileId)).limit(1);
    const [attachment] = await db.select({ id: periodAttachmentTable.id }).from(periodAttachmentTable).where(eq(periodAttachmentTable.fileId, fileId)).limit(1);
    const [snapshot] = await db.select({ id: periodSnapshotTable.id }).from(periodSnapshotTable).where(eq(periodSnapshotTable.exportFileId, fileId)).limit(1);
    if (link || attachment || snapshot) throw new DomainError('IN_USE', 'Berkas masih ditautkan dan tidak dapat dihapus.');

    await withActor(actor.id, async (tx) => {
      await tx.delete(fileTable).where(eq(fileTable.id, fileId));
    });

    // After the row is gone, so a failed blob delete cannot leave a row pointing at nothing.
    await getStorage().delete(file.storageKey);
  });
}
