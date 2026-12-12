import { describe, expect, it } from 'vitest';
import { resolveAuthCookieOptions } from './resolve-auth-cookie-options';

describe('resolveAuthCookieOptions', () => {
  it('sets HttpOnly and SameSite=Lax with Secure=false for local http URLs', () => {
    expect(resolveAuthCookieOptions('http://localhost:3000')).toEqual({
      useSecureCookies: false,
      defaultCookieAttributes: {
        httpOnly: true,
        sameSite: 'lax',
        secure: false,
      },
    });
  });

  it('enables Secure cookies when PUBLIC_BASE_URL uses https', () => {
    expect(resolveAuthCookieOptions('https://lkps.atmajaya.ac.id')).toEqual({
      useSecureCookies: true,
      defaultCookieAttributes: {
        httpOnly: true,
        sameSite: 'lax',
        secure: true,
      },
    });
  });

  it('falls back safely to non-secure when PUBLIC_BASE_URL is missing or invalid', () => {
    expect(resolveAuthCookieOptions(undefined).useSecureCookies).toBe(false);
    expect(resolveAuthCookieOptions('not-a-url').useSecureCookies).toBe(false);
  });
});
