import { canPerform } from '@shared/permissions/can-perform';
import type { SessionUser } from '@shared/types/session-user.type';
import { DomainError } from '../shared/domain-error';
import type { EntityConfig } from '../lkps/workflow/entity-registry';

/**
 * Entry write authorisation (PRD §5 D-21): every role holds `entries.manage_all` with no
 * per-owner row restriction. `_config` and `_ownerDosenId` stay in the signature so `saveEntry`
 * and verification actions keep a single authorisation seam.
 */
export function assertEntryAccess(user: SessionUser, _config: EntityConfig, _ownerDosenId: string | null): void {
  if (!canPerform(user, 'entries.manage_all')) {
    throw new DomainError('FORBIDDEN', 'Anda tidak memiliki akses ke entri ini.');
  }
}
