import { randomInt } from 'node:crypto';
import { eq } from 'drizzle-orm';
import { db } from '../db/client';
import { session } from '../db/auth-schema';
import { isDemoMode } from '../shared/is-demo-mode';
import { resolveDemoWindow } from '../shared/resolve-demo-window';

// Better Auth's `session.expiresIn` is read once, when the `authInstance` module singleton is
// built, so a random value there would be drawn per server process and shared by every user.
// Writing `expires_at` on the row is the only way to give each sign-in its own deadline, and
// Better Auth validates every request against that column, so the session dies server-side even
// with no JavaScript running in the browser.
export async function applyDemoSessionDeadline(sessionToken: string): Promise<Date | null> {
  if (!isDemoMode()) return null;

  const { minSeconds, maxSeconds } = resolveDemoWindow();
  const lifetimeSeconds = randomInt(minSeconds, maxSeconds + 1);
  const expiresAt = new Date(Date.now() + lifetimeSeconds * 1000);

  await db.update(session).set({ expiresAt }).where(eq(session.token, sessionToken));

  return expiresAt;
}
