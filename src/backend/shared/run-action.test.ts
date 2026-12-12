import { describe, expect, it, vi } from 'vitest';
import { runAction } from './run-action';
import { DomainError } from './domain-error';

describe('runAction', () => {
  it('returns ok with the data on success', async () => {
    await expect(runAction(async () => 'value')).resolves.toEqual({ ok: true, data: 'value' });
  });

  it('converts a thrown DomainError into a coded ActionResult, not an unhandled rejection', async () => {
    const result = await runAction(async () => {
      throw new DomainError('FORBIDDEN', 'Anda tidak memiliki akses untuk tindakan ini.');
    });
    expect(result).toEqual({ ok: false, code: 'FORBIDDEN', message: 'Anda tidak memiliki akses untuk tindakan ini.' });
  });

  it('returns a generic message with a logged reference id for unexpected errors without leaking details', async () => {
    const spy = vi.spyOn(console, 'error').mockImplementation(() => {});
    try {
      const result = await runAction(async () => {
        throw new Error('secret database password or SQL syntax error');
      });

      expect(result.ok).toBe(false);
      if (result.ok) return;
      expect(result.code).toBe('UNEXPECTED');
      expect(result.message).not.toContain('secret');
      const match = /Kode referensi: (ERR-[0-9A-F]{8})/.exec(result.message);
      expect(match).not.toBeNull();
      expect(spy).toHaveBeenCalledWith(`[${match![1]}]`, expect.any(Error));
    } finally {
      spy.mockRestore();
    }
  });
});
