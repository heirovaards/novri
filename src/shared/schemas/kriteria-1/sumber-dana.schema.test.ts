import { describe, expect, it } from 'vitest';
import { sumberDanaSchema } from './sumber-dana.schema';

const REF_ID = '11111111-1111-4111-8111-111111111111';

describe('sumberDanaSchema', () => {
  it('accepts a draft identified by a reference option alone, with blank years', () => {
    const result = sumberDanaSchema.safeParse({ intent: 'draft', kategoriId: REF_ID });

    expect(result.success).toBe(true);
    if (!result.success) return;
    expect(result.data).toMatchObject({ kategoriId: REF_ID, labelCustom: null, years: {} });
  });

  it('accepts a draft identified by "Lainnya" free text alone', () => {
    const result = sumberDanaSchema.safeParse({ intent: 'draft', labelCustom: 'Beasiswa Alumni' });

    expect(result.success).toBe(true);
    if (!result.success) return;
    expect(result.data).toMatchObject({ kategoriId: null, labelCustom: 'Beasiswa Alumni' });
  });

  it('refuses a row with neither a reference option nor a custom label, even as a draft', () => {
    const result = sumberDanaSchema.safeParse({ intent: 'draft' });

    expect(result.success).toBe(false);
    if (result.success) return;
    expect(result.error.issues.some((issue) => issue.path[0] === 'kategoriId')).toBe(true);
  });

  it('refuses a row carrying both a reference option and a custom label', () => {
    const result = sumberDanaSchema.safeParse({ intent: 'draft', kategoriId: REF_ID, labelCustom: 'Beasiswa Alumni' });

    expect(result.success).toBe(false);
    if (result.success) return;
    expect(result.error.issues.some((issue) => issue.path[0] === 'labelCustom')).toBe(true);
  });

  it('treats blank-string inputs the same as absent ones', () => {
    const result = sumberDanaSchema.safeParse({ intent: 'draft', kategoriId: '', labelCustom: '' });

    expect(result.success).toBe(false);
  });

  it('allows every year to stay blank on a draft', () => {
    const result = sumberDanaSchema.safeParse({ intent: 'draft', kategoriId: REF_ID, years: { [REF_ID]: null } });

    expect(result.success).toBe(true);
  });

  it('requires every given year to carry a number on submit, 0 included', () => {
    const blank = sumberDanaSchema.safeParse({ intent: 'submit', kategoriId: REF_ID, years: { [REF_ID]: null } });
    expect(blank.success).toBe(false);

    const zero = sumberDanaSchema.safeParse({ intent: 'submit', kategoriId: REF_ID, years: { [REF_ID]: 0 } });
    expect(zero.success).toBe(true);
  });

  it('requires at least one year on submit', () => {
    const result = sumberDanaSchema.safeParse({ intent: 'submit', kategoriId: REF_ID, years: {} });

    expect(result.success).toBe(false);
  });
});
