import { describe, expect, it } from 'vitest';
import { ruleV21FileTypeAndSize } from './v21-file-type-and-size.rule';

const FIVE_MB = 5 * 1024 * 1024;

describe('ruleV21FileTypeAndSize', () => {
  it.each([['application/pdf'], ['image/jpeg'], ['image/png']])('accepts %s within the limit', (mime) => {
    expect(ruleV21FileTypeAndSize({ mime, sizeBytes: 1024, maxSizeBytes: FIVE_MB })).toBeNull();
  });

  it('rejects a file over the limit as a size problem', () => {
    const result = ruleV21FileTypeAndSize({ mime: 'application/pdf', sizeBytes: 6 * 1024 * 1024, maxSizeBytes: FIVE_MB });
    expect(result?.reason).toBe('size');
    expect(result?.violation).toMatchObject({ ruleId: 'V-21', severity: 'error', message: 'Ukuran file melebihi 5 MB.' });
  });

  it('states the configured limit rather than a hardcoded 5 MB', () => {
    const result = ruleV21FileTypeAndSize({ mime: 'application/pdf', sizeBytes: 11 * 1024 * 1024, maxSizeBytes: 10 * 1024 * 1024 });
    expect(result?.violation.message).toBe('Ukuran file melebihi 10 MB.');
  });

  it('rejects an unsupported type', () => {
    const result = ruleV21FileTypeAndSize({ mime: 'application/x-msdownload', sizeBytes: 1024, maxSizeBytes: FIVE_MB });
    expect(result?.reason).toBe('type');
    expect(result?.violation.message).toBe('Jenis file tidak didukung.');
  });

  it('rejects content that matched no signature', () => {
    const result = ruleV21FileTypeAndSize({ mime: null, sizeBytes: 1024, maxSizeBytes: FIVE_MB });
    expect(result?.reason).toBe('type');
  });

  it('reports size before type when both are wrong', () => {
    const result = ruleV21FileTypeAndSize({ mime: null, sizeBytes: 6 * 1024 * 1024, maxSizeBytes: FIVE_MB });
    expect(result?.reason).toBe('size');
  });

  it('accepts a file exactly on the limit', () => {
    expect(ruleV21FileTypeAndSize({ mime: 'image/png', sizeBytes: FIVE_MB, maxSizeBytes: FIVE_MB })).toBeNull();
  });
});
