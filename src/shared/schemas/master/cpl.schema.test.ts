import { describe, expect, it } from 'vitest';
import { cplSchema } from './cpl.schema';

describe('cplSchema', () => {
  it('accepts a valid record', () => {
    expect(cplSchema.safeParse({ kode: 'CPL 01', deskripsi: 'Deskripsi contoh' }).success).toBe(true);
  });

  it('rejects an empty kode', () => {
    expect(cplSchema.safeParse({ kode: '', deskripsi: 'Deskripsi contoh' }).success).toBe(false);
  });

  it('rejects an empty deskripsi', () => {
    expect(cplSchema.safeParse({ kode: 'CPL 01', deskripsi: '' }).success).toBe(false);
  });
});
