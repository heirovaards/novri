'use client';

import { useEffect } from 'react';
import { appRoutes } from '@shared/constants/app-routes';
import { signOutAction } from '@backend/features/auth/actions/sign-out.action';
import { endDemoSession } from '../../lib/end-demo-session';

/**
 * Ends the session the moment its deadline passes, without saving anything in flight.
 *
 * The server is the real boundary — Better Auth rejects the session on the next request whatever
 * the browser does — so this exists only to make the logout immediate rather than waiting for the
 * user's next click. It renders nothing and says nothing: the logout is silent by design.
 *
 * `window.location.replace` rather than `router.push`, because a soft navigation keeps Next's
 * client router cache, which still holds the RSC payload of every screen the user opened — their
 * data would stay readable in the browser after the logout.
 */
export function DemoSessionGuard({ expiresAt }: { expiresAt: Date }) {
  useEffect(() => {
    const teardown = () =>
      void endDemoSession({
        signOut: signOutAction,
        clearStorage: () => {
          window.localStorage.clear();
          window.sessionStorage.clear();
        },
        redirect: () => window.location.replace(appRoutes.login),
      });

    const remainingMs = expiresAt.getTime() - Date.now();
    if (remainingMs <= 0) {
      teardown();
      return;
    }

    const timer = window.setTimeout(teardown, remainingMs);
    return () => window.clearTimeout(timer);
  }, [expiresAt]);

  return null;
}
