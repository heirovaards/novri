import { DomainError } from '../shared/domain-error';

function parseOrigin(value: string): string | null {
  try {
    const url = new URL(value);
    if (url.protocol !== 'http:' && url.protocol !== 'https:') return null;
    return url.origin;
  } catch {
    return null;
  }
}

/**
 * Verifies same-origin for state-changing route handlers (TRD §20.3 CSRF control).
 * Rejects any mismatched or malformed `Origin`, mismatched `Referer`, or cross-site
 * `Sec-Fetch-Site` header against `PUBLIC_BASE_URL` (falling back to the request URL origin).
 */
export function assertSameOrigin(request: Request, publicBaseUrl = process.env.PUBLIC_BASE_URL): void {
  const expectedOrigin = (publicBaseUrl ? parseOrigin(publicBaseUrl) : null) ?? parseOrigin(request.url);
  if (!expectedOrigin) return;

  const originHeader = request.headers.get('origin');
  if (originHeader !== null) {
    const parsedOrigin = parseOrigin(originHeader);
    if (!parsedOrigin || parsedOrigin !== expectedOrigin) {
      throw new DomainError('FORBIDDEN', 'Permintaan lintas origin ditolak.');
    }
    return;
  }

  const refererHeader = request.headers.get('referer');
  if (refererHeader !== null) {
    const parsedReferer = parseOrigin(refererHeader);
    if (!parsedReferer || parsedReferer !== expectedOrigin) {
      throw new DomainError('FORBIDDEN', 'Permintaan lintas origin ditolak.');
    }
    return;
  }

  const secFetchSite = request.headers.get('sec-fetch-site');
  if (secFetchSite !== null && secFetchSite !== 'same-origin' && secFetchSite !== 'none') {
    throw new DomainError('FORBIDDEN', 'Permintaan lintas origin ditolak.');
  }
}
