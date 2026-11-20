import { canPerform } from '@shared/permissions/can-perform';
import type { SessionUser } from '@shared/types/session-user.type';
import { DomainError } from '../shared/domain-error';
import type { EntityConfig } from '../lkps/workflow/entity-registry';

/**
 * TRD §13.3. Whoever may manage every entry passes; otherwise the caller must both hold
 * `entries.manage_own` and actually own the row.
 *
 * `ownerDosenId` is the owner the row has, or on a create the owner it is about to get — the
 * same check covers both, which is what stops a DTPR filing an entry under someone else's name.
 * A `prodi`-owned entity has no personal owner, so "own" can never be true there and the
 * capability alone is not enough.
 */
export function assertEntryAccess(user: SessionUser, config: EntityConfig, ownerDosenId: string | null): void {
  if (canPerform(user, 'entries.manage_all')) return;

  const forbidden = new DomainError('FORBIDDEN', 'Anda tidak memiliki akses ke entri ini.');
  if (!canPerform(user, 'entries.manage_own')) throw forbidden;
  if (config.ownerMode === 'prodi') throw forbidden;
  if (!user.dosenId || ownerDosenId !== user.dosenId) throw forbidden;
}
