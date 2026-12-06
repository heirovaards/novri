import { canPerform } from '@shared/permissions/can-perform';
import { appRoutes } from '@shared/constants/app-routes';
import { requireSessionUser } from '../../../auth/require-session-user';
import { db } from '../../../db/client';
import { loadAllEntryResults } from '../../../lkps/workflow/load-all-entry-results';
import { getCurrentProdiId } from '../../../shared/get-current-prodi-id';
import { getActivePeriodQuery } from '../../period/queries/get-active-period.query';

export type NotificationCounts = { count: number; href: string };

/**
 * The top-bar bell (PRD FR-17.1–17.2): for Kaprodi, the number of `submitted` entries across the
 * whole prodi; for every other role, the number of their *own* `returned` entries — 0 for an
 * Admin Prodi/Admin Sistem with no linked Dosen, not an error, since FR-17 names no exclusion for
 * them specifically.
 *
 * Called once from `app/(app)/layout.tsx` (a Server Component) and threaded down as a plain prop
 * through `AppShell` → `AppTopbar` → `NotificationBell`, all of which are client components and
 * so cannot call a query themselves — "server-rendered in the shell layout; no polling" is the
 * phase file's own Step 6.
 */
export async function getNotificationCountsQuery(): Promise<NotificationCounts> {
  const user = await requireSessionUser();
  const period = await getActivePeriodQuery();
  if (!period) return { count: 0, href: appRoutes.dashboard };

  const prodiId = await getCurrentProdiId();
  const resultsByEntity = await loadAllEntryResults(db, { prodiId, period });
  const allRows = [...resultsByEntity.values()].flat();

  if (canPerform(user, 'entries.verify')) {
    return { count: allRows.filter((row) => row.row.status === 'submitted').length, href: appRoutes.verifikasi };
  }

  if (!user.dosenId) return { count: 0, href: `${appRoutes.dashboard}#tugas-saya` };

  const count = allRows.filter((row) => row.row.ownerDosenId === user.dosenId && row.row.status === 'returned').length;
  return { count, href: `${appRoutes.dashboard}#tugas-saya` };
}
