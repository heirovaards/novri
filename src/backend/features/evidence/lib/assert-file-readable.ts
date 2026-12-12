import { canPerform } from '@shared/permissions/can-perform';
import type { SessionUser } from '@shared/types/session-user.type';
import { DomainError } from '../../../shared/domain-error';

export type ReadableFile = { id: string; prodiId: string; uploadedBy: string | null };

/**
 * Download authorisation (PRD §5 D-21): every role holds `evidence.view_all`, so any authenticated
 * caller with that capability may read any file belonging to this prodi.
 */
export async function assertFileReadable(user: SessionUser, file: ReadableFile, prodiId: string): Promise<void> {
  if (file.prodiId !== prodiId || !canPerform(user, 'evidence.view_all')) {
    throw new DomainError('FORBIDDEN', 'Anda tidak memiliki akses ke berkas ini.');
  }
}
