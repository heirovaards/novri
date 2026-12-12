import { describe, expect, it, vi } from 'vitest';
import { DomainError } from './domain-error';
import { jsonErrorResponse } from './json-error-response';

describe('jsonErrorResponse', () => {
  it('maps DomainError to its HTTP status and message', async () => {
    const response = jsonErrorResponse(new DomainError('FORBIDDEN', 'Akses ditolak.'));
    expect(response.status).toBe(403);
    expect(await response.json()).toEqual({ code: 'FORBIDDEN', message: 'Akses ditolak.' });
  });

  it('returns 500 with a generic message and logged reference id for unexpected errors', async () => {
    const spy = vi.spyOn(console, 'error').mockImplementation(() => {});
    try {
      const response = jsonErrorResponse(new Error('internal pg detail'));
      expect(response.status).toBe(500);
      const body = (await response.json()) as { code: string; message: string; refId: string };
      expect(body.code).toBe('UNEXPECTED');
      expect(body.message).not.toContain('internal pg detail');
      expect(body.refId).toMatch(/^ERR-[0-9A-F]{8}$/);
      expect(body.message).toContain(body.refId);
      expect(spy).toHaveBeenCalledWith(`[${body.refId}]`, expect.any(Error));
    } finally {
      spy.mockRestore();
    }
  });
});
