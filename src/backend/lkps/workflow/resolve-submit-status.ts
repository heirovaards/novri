import type { SessionUser } from '@shared/types/session-user.type';

/**
 * Where "Ajukan" lands (D-12): a user holding the Kaprodi role verifies in the same act, and the
 * audit trail records it as self-verified. Everyone else lands on `submitted`.
 */
export function resolveSubmitStatus(user: Pick<SessionUser, 'roles'>): { status: 'submitted' | 'verified'; selfVerified: boolean } {
  return user.roles.includes('kaprodi') ? { status: 'verified', selfVerified: true } : { status: 'submitted', selfVerified: false };
}
