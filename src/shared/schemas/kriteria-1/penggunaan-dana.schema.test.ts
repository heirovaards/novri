import { describe, expect, it } from 'vitest';
import { penggunaanDanaSchema } from './penggunaan-dana.schema';

const REF_ID = '22222222-2222-4222-8222-222222222222';

describe('penggunaanDanaSchema', () => {
  it('accepts a draft identified by a reference option alone, with blank years', () => {
    const result = penggunaanDanaSchema.safeParse({ intent: 'draft', kategoriId: REF_ID });

    expect(result.success).toBe(true);
    if (!result.success) return;
    expect(result.data).toMatchObject({ kategoriId: REF_ID, labelCustom: null, years: {} });
  });

  it('accepts a draft identified by "Lainnya" free text alone', () => {
    const result = penggunaanDanaSchema.safeParse({ intent: 'draft', labelCustom: 'Riset Internal' });

    expect(result.success).toBe(true);
    if (!result.success) return;
    expect(result.data).toMatchObject({ kategoriId: null, labelCustom: 'Riset Internal' });
  });

  it('refuses a row with neither a reference option nor a custom label, even as a draft', () => {
    const result = penggunaanDanaSchema.safeParse({ intent: 'draft' });

    expect(result.success).toBe(false);
    if (result.success) return;
    expect(result.error.issues.some((issue) => issue.path[0] === 'kategoriId')).toBe(true);
  });

  it('refuses a row carrying both a reference option and a custom label', () => {
    const result = penggunaanDanaSchema.safeParse({ intent: 'draft', kategoriId: REF_ID, labelCustom: 'Riset Internal' });

    expect(result.success).toBe(false);
    if (result.success) return;
    expect(result.error.issues.some((issue) => issue.path[0] === 'labelCustom')).toBe(true);
  });

  it('allows every year to stay blank on a draft', () => {
    const result = penggunaanDanaSchema.safeParse({ intent: 'draft', kategoriId: REF_ID, years: { [REF_ID]: null } });

    expect(result.success).toBe(true);
  });

  it('requires every given year to carry a number on submit, 0 included', () => {
    const blank = penggunaanDanaSchema.safeParse({ intent: 'submit', kategoriId: REF_ID, years: { [REF_ID]: null } });
    expect(blank.success).toBe(false);

    const zero = penggunaanDanaSchema.safeParse({ intent: 'submit', kategoriId: REF_ID, years: { [REF_ID]: 0 } });
    expect(zero.success).toBe(true);
  });

  it('requires at least one year on submit', () => {
    const result = penggunaanDanaSchema.safeParse({ intent: 'submit', kategoriId: REF_ID, years: {} });

    expect(result.success).toBe(false);
  });
});
