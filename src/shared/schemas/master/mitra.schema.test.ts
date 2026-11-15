import { describe, expect, it } from 'vitest';
import { mitraSchema } from './mitra.schema';

describe('mitraSchema', () => {
  it('accepts a valid record', () => {
    expect(mitraSchema.safeParse({ nama: 'Mitra Contoh', jenisId: null, negara: 'Indonesia' }).success).toBe(true);
  });

  it('rejects an empty name', () => {
    expect(mitraSchema.safeParse({ nama: '' }).success).toBe(false);
  });

  it('defaults negara to Indonesia when omitted', () => {
    const result = mitraSchema.safeParse({ nama: 'Mitra Contoh' });
    expect(result.success).toBe(true);
    if (result.success) expect(result.data.negara).toBe('Indonesia');
  });

  it('allows a null jenisId', () => {
    expect(mitraSchema.safeParse({ nama: 'Mitra Contoh', jenisId: null }).success).toBe(true);
  });

  it('rejects a non-uuid jenisId', () => {
    expect(mitraSchema.safeParse({ nama: 'Mitra Contoh', jenisId: 'bad-id' }).success).toBe(false);
  });
});
