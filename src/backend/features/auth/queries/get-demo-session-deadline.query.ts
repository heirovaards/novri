import { headers } from 'next/headers';
import { authInstance } from '../../../auth/auth-instance';
import { isDemoMode } from '../../../shared/is-demo-mode';

/**
 * The caller's own session deadline, or `null` when demo mode is off or nobody is signed in.
 *
 * Called once from `app/(app)/layout.tsx` and threaded down to `DemoSessionGuard` as a plain
 * prop, the same shape as `getNotificationCountsQuery`. It reads nothing but the requester's own
 * session row, so it needs no capability check of its own; the layout has already run
 * `requireSessionUser()` by the time this resolves.
 *
 * The demo-mode check comes first so a normal deployment pays no database round trip for a
 * feature it does not use.
 */
export async function getDemoSessionDeadlineQuery(): Promise<Date | null> {
  if (!isDemoMode()) return null;

  const result = await authInstance.api.getSession({ headers: await headers() });
  return result?.session.expiresAt ?? null;
}
