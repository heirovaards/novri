type AuthCookieOptions = {
  useSecureCookies: boolean;
  defaultCookieAttributes: {
    httpOnly: true;
    sameSite: 'lax';
    secure: boolean;
  };
};

function isHttpsUrl(url: string | undefined): boolean {
  if (!url) return false;
  try {
    return new URL(url).protocol === 'https:';
  } catch {
    return false;
  }
}

/**
 * Derives Better Auth cookie flags from PUBLIC_BASE_URL (Phase 18 Step 3, TRD §20).
 * Explicit `useSecureCookies` avoids Better Auth defaulting to Secure in production mode
 * when UAT or Playwright serves `next start` over plain http://localhost:3000, while still
 * enabling Secure automatically whenever PUBLIC_BASE_URL is https://.
 */
export function resolveAuthCookieOptions(publicBaseUrl = process.env.PUBLIC_BASE_URL): AuthCookieOptions {
  const useSecureCookies = isHttpsUrl(publicBaseUrl);
  return {
    useSecureCookies,
    defaultCookieAttributes: {
      httpOnly: true,
      sameSite: 'lax',
      secure: useSecureCookies,
    },
  };
}
