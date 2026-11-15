import { describe, expect, it } from 'vitest';
import { mataKuliahSchema } from './mata-kuliah.schema';

const VALID = { kode: 'MK001', nama: 'Mata Kuliah Contoh', sks: 3, semester: 1 };

describe('mataKuliahSchema', () => {
  it('accepts a valid record', () => {
    expect(mataKuliahSchema.safeParse(VALID).success).toBe(true);
  });

  it('rejects sks below 1', () => {
    expect(mataKuliahSchema.safeParse({ ...VALID, sks: 0 }).success).toBe(false);
  });

  it('rejects sks above 8', () => {
    expect(mataKuliahSchema.safeParse({ ...VALID, sks: 9 }).success).toBe(false);
  });

  it('rejects semester below 1', () => {
    expect(mataKuliahSchema.safeParse({ ...VALID, semester: 0 }).success).toBe(false);
  });

  it('rejects semester above 14', () => {
    expect(mataKuliahSchema.safeParse({ ...VALID, semester: 15 }).success).toBe(false);
  });

  it('defaults pengampuDosenIds to an empty array', () => {
    const result = mataKuliahSchema.safeParse(VALID);
    expect(result.success).toBe(true);
    if (result.success) expect(result.data.pengampuDosenIds).toEqual([]);
  });

  it('accepts pengampuDosenIds entries', () => {
    expect(mataKuliahSchema.safeParse({ ...VALID, pengampuDosenIds: ['11111111-1111-4111-8111-111111111111'] }).success).toBe(true);
  });

  it('rejects a non-uuid pengampuDosenIds entry', () => {
    expect(mataKuliahSchema.safeParse({ ...VALID, pengampuDosenIds: ['not-a-uuid'] }).success).toBe(false);
  });
});
