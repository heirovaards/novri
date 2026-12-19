import { describe, expect, it } from 'vitest';
import nextConfig from '../next.config';

describe('next.config.ts security headers', () => {
  it('configures CSP, X-Frame-Options, X-Content-Type-Options and Referrer-Policy on all routes', async () => {
    expect(nextConfig.headers).toBeDefined();
    const rules = await nextConfig.headers!();
    const catchAll = rules.find((rule) => rule.source === '/:path*');
    expect(catchAll).toBeDefined();

    const byKey = new Map(catchAll!.headers.map((header) => [header.key, header.value]));
    expect(byKey.get('X-Frame-Options')).toBe('DENY');
    expect(byKey.get('X-Content-Type-Options')).toBe('nosniff');
    expect(byKey.get('Referrer-Policy')).toBe('same-origin');

    const csp = byKey.get('Content-Security-Policy') ?? '';
    expect(csp).toContain("default-src 'self'");
    // Next.js App Router hydration requires 'unsafe-inline'; nonces are intentionally avoided.
    expect(csp).toContain("script-src 'self' 'unsafe-inline'");
    expect(csp).not.toContain("'unsafe-eval'");
    expect(csp).toContain("img-src 'self' data: blob:");
    expect(csp).toContain("object-src 'self'");
    expect(csp).toContain("frame-ancestors 'none'");
  });
});
