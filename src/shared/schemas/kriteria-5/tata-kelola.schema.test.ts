import { describe, expect, it } from 'vitest';
import { tataKelolaSchema } from './tata-kelola.schema';

const REF_ID = '11111111-1111-4111-8111-111111111111';

describe('tataKelolaSchema', () => {
  it('accepts a draft identified by a reference option alone', () => {
    const result = tataKelolaSchema.safeParse({ intent: 'draft', jenisId: REF_ID });

    expect(result.success).toBe(true);
    if (!result.success) return;
    expect(result.data).toMatchObject({ jenisId: REF_ID, jenisCustom: null });
  });

  it('accepts a draft identified by "Lainnya" free text alone', () => {
    const result = tataKelolaSchema.safeParse({ intent: 'draft', jenisCustom: 'Sistem Arsip Digital' });

    expect(result.success).toBe(true);
    if (!result.success) return;
    expect(result.data).toMatchObject({ jenisId: null, jenisCustom: 'Sistem Arsip Digital' });
  });

  it('refuses a row with neither a reference option nor a custom label, even as a draft', () => {
    const result = tataKelolaSchema.safeParse({ intent: 'draft' });

    expect(result.success).toBe(false);
    if (result.success) return;
    expect(result.error.issues.some((issue) => issue.path[0] === 'jenisId')).toBe(true);
  });

  it('refuses a row carrying both a reference option and a custom label', () => {
    const result = tataKelolaSchema.safeParse({ intent: 'draft', jenisId: REF_ID, jenisCustom: 'Sistem Arsip Digital' });

    expect(result.success).toBe(false);
    if (result.success) return;
    expect(result.error.issues.some((issue) => issue.path[0] === 'jenisCustom')).toBe(true);
  });

  it('allows namaSistem/akses/unitPengelola to stay blank on a draft', () => {
    const result = tataKelolaSchema.safeParse({ intent: 'draft', jenisId: REF_ID });

    expect(result.success).toBe(true);
  });

  it('requires namaSistem, akses and unitPengelola on submit', () => {
    const result = tataKelolaSchema.safeParse({ intent: 'submit', jenisId: REF_ID });

    expect(result.success).toBe(false);
    if (result.success) return;
    const fields = result.error.issues.map((issue) => issue.path[0]);
    expect(fields).toEqual(expect.arrayContaining(['namaSistem', 'akses', 'unitPengelola']));
  });

  it('accepts a fully filled submit', () => {
    const result = tataKelolaSchema.safeParse({ intent: 'submit', jenisId: REF_ID, namaSistem: 'SIAKAD', akses: 'internet', unitPengelola: 'UPT TIK' });

    expect(result.success).toBe(true);
  });
});
