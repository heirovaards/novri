import { describe, expect, it } from 'vitest';
import { buildStorageKey } from './build-storage-key';

const PRODI_ID = '11111111-2222-3333-4444-555555555555';

describe('buildStorageKey', () => {
  it('builds {prodiId}/{yyyy}/{mm}/{uuid}.{ext}', () => {
    const key = buildStorageKey({ prodiId: PRODI_ID, ext: 'pdf', now: new Date('2026-11-16T10:00:00Z') });
    expect(key).toMatch(new RegExp(`^${PRODI_ID}/2026/11/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\\.pdf$`));
  });

  it('zero-pads a single-digit month', () => {
    const key = buildStorageKey({ prodiId: PRODI_ID, ext: 'png', now: new Date('2026-01-05T10:00:00Z') });
    expect(key.startsWith(`${PRODI_ID}/2026/01/`)).toBe(true);
  });

  it('gives every call its own uuid', () => {
    const first = buildStorageKey({ prodiId: PRODI_ID, ext: 'jpg' });
    const second = buildStorageKey({ prodiId: PRODI_ID, ext: 'jpg' });
    expect(first).not.toBe(second);
  });
});
