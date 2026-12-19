import { betterAuth } from 'better-auth';
import { drizzleAdapter } from 'better-auth/adapters/drizzle';
import { admin } from 'better-auth/plugins';
import { nextCookies } from 'better-auth/next-js';
import { db } from '@backend/db/client';
import * as authSchema from '@backend/db/auth-schema';
import { isDemoMode } from '../shared/is-demo-mode';
import { resolveAuthCookieOptions } from './resolve-auth-cookie-options';

export const authInstance = betterAuth({
  database: drizzleAdapter(db, { provider: 'pg', schema: authSchema }),
  advanced: resolveAuthCookieOptions(),
  emailAndPassword: {
    enabled: true,
    disableSignUp: true,
    minPasswordLength: 10,
  },
  user: {
    additionalFields: {
      mustChangePassword: { type: 'boolean', defaultValue: true },
    },
  },
  session: {
    expiresIn: Number(process.env.SESSION_IDLE_MINUTES ?? 60) * 60,
    updateAge: 300,
    // Better Auth refreshes any session whose remaining time has fallen below
    // `expiresIn - updateAge` back to the full `expiresIn`, which would undo the short deadline
    // `applyDemoSessionDeadline` writes onto the row — the session would be extended to an hour
    // on the demo user's very first page load. Demo mode therefore turns refreshing off outright;
    // a demo session is meant to end, never to be renewed.
    disableSessionRefresh: isDemoMode(),
  },
  rateLimit: {
    enabled: true,
    customRules: {
      '/sign-in/email': { window: 15 * 60, max: 5 },
    },
  },
  plugins: [admin(), nextCookies()],
});
