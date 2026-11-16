import { eq } from 'drizzle-orm';
import { canPerform } from '@shared/permissions/can-perform';
import type { SessionUser } from '@shared/types/session-user.type';
import { db } from '../../../db/client';
import { evidenceLinkTable } from '../../../db/tables/evidence-link.table';
import { DomainError } from '../../../shared/domain-error';

export type ReadableFile = { id: string; prodiId: string; uploadedBy: string | null };

/**
 * PHASE 06 COMPLETES THIS. Ownership of entries does not exist yet, so this says "no" to
 * everyone: the three groups that may read a linked entry today — Kaprodi, Admin Prodi and the
 * uploader — are already allowed by the checks above the call site. Phase 06 replaces the body
 * with a real ownership lookup per entity type, at which point DTPR and Dosen start passing
 * here for entries they own.
 */
// eslint-disable-next-line @typescript-eslint/no-unused-vars -- the signature is what Phase 06 fills in
async function canReadLinkedEntity(user: SessionUser, entityType: string, entityId: string): Promise<boolean> {
  return false;
}

export async function assertFileReadable(user: SessionUser, file: ReadableFile, prodiId: string): Promise<void> {
  if (file.prodiId !== prodiId) throw new DomainError('FORBIDDEN', 'Anda tidak memiliki akses ke berkas ini.');

  if (canPerform(user, 'evidence.view_all')) return;
  if (file.uploadedBy === user.id) return;

  const links = await db.select({ entityType: evidenceLinkTable.entityType, entityId: evidenceLinkTable.entityId }).from(evidenceLinkTable).where(eq(evidenceLinkTable.fileId, file.id));

  for (const link of links) {
    if (await canReadLinkedEntity(user, link.entityType, link.entityId)) return;
  }

  throw new DomainError('FORBIDDEN', 'Anda tidak memiliki akses ke berkas ini.');
}
