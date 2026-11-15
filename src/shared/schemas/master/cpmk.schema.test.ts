import { describe, expect, it } from 'vitest';
import { cpmkSchema } from './cpmk.schema';

const VALID = { cplId: '11111111-1111-4111-8111-111111111111', kode: 'CPMK 1', deskripsi: 'Deskripsi contoh' };

describe('cpmkSchema', () => {
  it('accepts a valid record', () => {
    expect(cpmkSchema.safeParse(VALID).success).toBe(true);
  });

  it('rejects a missing cplId', () => {
    const { cplId, ...rest } = VALID;
    void cplId;
    expect(cpmkSchema.safeParse(rest).success).toBe(false);
  });

  it('rejects a non-uuid cplId', () => {
    expect(cpmkSchema.safeParse({ ...VALID, cplId: 'not-a-uuid' }).success).toBe(false);
  });

  it('rejects an empty kode', () => {
    expect(cpmkSchema.safeParse({ ...VALID, kode: '' }).success).toBe(false);
  });
});
