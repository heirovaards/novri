'use server';

import { and, desc, eq, ilike } from 'drizzle-orm';
import { canPerform } from '@shared/permissions/can-perform';
import type { FileRef } from '@shared/types/file-ref.type';
import { requireActor } from '../../../auth/require-actor';
import { DomainError } from '../../../shared/domain-error';
import { getCurrentProdiId } from '../../../shared/get-current-prodi-id';
import { db } from '../../../db/client';
import { fileTable } from '../../../db/tables/file.table';

/** Backs "Pilih dari pustaka bukti". DTPR and Dosen see only their own uploads (FR-10.9). */
export async function searchEvidenceOptionsQuery(query: string): Promise<FileRef[]> {
  const actor = await requireActor();
  const prodiId = await getCurrentProdiId();

  const seesEveryFile = canPerform(actor, 'evidence.view_all');
  if (!seesEveryFile && !canPerform(actor, 'evidence.view_own')) {
    throw new DomainError('FORBIDDEN', 'Anda tidak memiliki akses ke pustaka bukti.');
  }

  const scope = [eq(fileTable.prodiId, prodiId)];
  if (!seesEveryFile) scope.push(eq(fileTable.uploadedBy, actor.id));
  if (query.trim() !== '') scope.push(ilike(fileTable.originalName, `%${query.trim()}%`));

  return db
    .select({ id: fileTable.id, name: fileTable.originalName, size: fileTable.sizeBytes, mime: fileTable.mime })
    .from(fileTable)
    .where(and(...scope))
    .orderBy(desc(fileTable.createdAt))
    .limit(20);
}
