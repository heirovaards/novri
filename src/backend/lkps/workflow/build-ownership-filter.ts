import { eq, getTableColumns, sql, type SQL } from 'drizzle-orm';
import type { AnyColumn } from 'drizzle-orm';
import { canPerform } from '@shared/permissions/can-perform';
import type { SessionUser } from '@shared/types/session-user.type';
import type { EntityConfig } from './entity-registry';

/**
 * `assertEntryAccess` expressed as SQL, so a list shows exactly the rows its owner is allowed to
 * open (TRD §13.3). The two must agree: a row a list offers but the action then refuses is a
 * worse bug than one the list never shows.
 *
 * Returns `undefined` when the caller may see everything. A caller who may see nothing gets a
 * condition that matches no row rather than `undefined`, so forgetting to handle the case cannot
 * silently widen a list to the whole prodi.
 */
export function buildOwnershipFilter(user: SessionUser, config: EntityConfig): SQL | undefined {
  if (canPerform(user, 'entries.manage_all')) return undefined;

  const matchesNothing = sql`false`;
  if (!canPerform(user, 'entries.manage_own')) return matchesNothing;
  if (config.ownerMode === 'prodi' || !user.dosenId) return matchesNothing;

  const columns = getTableColumns(config.table) as Record<string, AnyColumn | undefined>;
  const ownerDosenId = columns.ownerDosenId;
  if (!ownerDosenId) return matchesNothing;

  return eq(ownerDosenId, user.dosenId);
}
