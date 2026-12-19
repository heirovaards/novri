import { describe, expect, it } from 'vitest';
import { DomainError } from '../shared/domain-error';
import { assertSameOrigin } from './assert-same-origin';

describe('assertSameOrigin', () => {
  it('allows matching Origin against PUBLIC_BASE_URL', () => {
    const request = new Request('http://localhost:3000/api/files', {
      method: 'POST',
      headers: { origin: 'http://localhost:3000' },
    });
    expect(() => assertSameOrigin(request, 'http://localhost:3000')).not.toThrow();
  });

  it('rejects mismatched Origin with FORBIDDEN', () => {
    const request = new Request('http://localhost:3000/api/files', {
      method: 'POST',
      headers: { origin: 'https://evil.example' },
    });
    expect(() => assertSameOrigin(request, 'http://localhost:3000')).toThrow(DomainError);
  });

  it('rejects Origin: null (sandboxed iframe / opaque origin)', () => {
    const request = new Request('http://localhost:3000/api/files', {
      method: 'POST',
      headers: { origin: 'null' },
    });
    expect(() => assertSameOrigin(request, 'http://localhost:3000')).toThrow(DomainError);
  });

  it('rejects mismatched Referer when Origin is absent', () => {
    const request = new Request('http://localhost:3000/api/files', {
      method: 'POST',
      headers: { referer: 'https://evil.example/page' },
    });
    expect(() => assertSameOrigin(request, 'http://localhost:3000')).toThrow(DomainError);
  });

  it('rejects cross-site Sec-Fetch-Site when Origin and Referer are absent', () => {
    const request = new Request('http://localhost:3000/api/files', {
      method: 'POST',
      headers: { 'sec-fetch-site': 'cross-site' },
    });
    expect(() => assertSameOrigin(request, 'http://localhost:3000')).toThrow(DomainError);
  });

  it('allows same-origin Sec-Fetch-Site and headerless non-browser calls', () => {
    const sameOriginReq = new Request('http://localhost:3000/api/files', {
      method: 'POST',
      headers: { 'sec-fetch-site': 'same-origin' },
    });
    const plainReq = new Request('http://localhost:3000/api/files', { method: 'POST' });
    expect(() => assertSameOrigin(sameOriginReq, 'http://localhost:3000')).not.toThrow();
    expect(() => assertSameOrigin(plainReq, 'http://localhost:3000')).not.toThrow();
  });
});
