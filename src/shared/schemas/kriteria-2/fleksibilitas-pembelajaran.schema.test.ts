import { describe, expect, it } from 'vitest';
import { fleksibilitasPembelajaranSchema } from './fleksibilitas-pembelajaran.schema';

const REF_ID = '11111111-1111-4111-8111-111111111111';

describe('fleksibilitasPembelajaranSchema', () => {
  it('accepts a draft identified by a reference option alone, with blank years', () => {
    const result = fleksibilitasPembelajaranSchema.safeParse({ intent: 'draft', bentukId: REF_ID });

    expect(result.success).toBe(true);
    if (!result.success) return;
    expect(result.data).toMatchObject({ bentukId: REF_ID, labelCustom: null, years: {} });
  });

  it('accepts a draft identified by "Lainnya" free text alone', () => {
    const result = fleksibilitasPembelajaranSchema.safeParse({ intent: 'draft', labelCustom: 'Kelas Daring' });

    expect(result.success).toBe(true);
    if (!result.success) return;
    expect(result.data).toMatchObject({ bentukId: null, labelCustom: 'Kelas Daring' });
  });

  it('refuses a row with neither a reference option nor a custom label, even as a draft', () => {
    const result = fleksibilitasPembelajaranSchema.safeParse({ intent: 'draft' });

    expect(result.success).toBe(false);
    if (result.success) return;
    expect(result.error.issues.some((issue) => issue.path[0] === 'bentukId')).toBe(true);
  });

  it('refuses a row carrying both a reference option and a custom label', () => {
    const result = fleksibilitasPembelajaranSchema.safeParse({ intent: 'draft', bentukId: REF_ID, labelCustom: 'Kelas Daring' });

    expect(result.success).toBe(false);
    if (result.success) return;
    expect(result.error.issues.some((issue) => issue.path[0] === 'labelCustom')).toBe(true);
  });

  it('treats blank-string inputs the same as absent ones', () => {
    const result = fleksibilitasPembelajaranSchema.safeParse({ intent: 'draft', bentukId: '', labelCustom: '' });

    expect(result.success).toBe(false);
  });

  it('allows every year to stay blank on a draft', () => {
    const result = fleksibilitasPembelajaranSchema.safeParse({ intent: 'draft', bentukId: REF_ID, years: { [REF_ID]: null } });

    expect(result.success).toBe(true);
  });

  it('requires every given year to carry a number on submit, 0 included', () => {
    const blank = fleksibilitasPembelajaranSchema.safeParse({ intent: 'submit', bentukId: REF_ID, years: { [REF_ID]: null } });
    expect(blank.success).toBe(false);

    const zero = fleksibilitasPembelajaranSchema.safeParse({ intent: 'submit', bentukId: REF_ID, years: { [REF_ID]: 0 } });
    expect(zero.success).toBe(true);
  });

  it('requires at least one year on submit', () => {
    const result = fleksibilitasPembelajaranSchema.safeParse({ intent: 'submit', bentukId: REF_ID, years: {} });

    expect(result.success).toBe(false);
  });
});
