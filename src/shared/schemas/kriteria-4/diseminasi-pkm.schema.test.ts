import { describe, expect, it } from 'vitest';
import { diseminasiPkmSchema } from './diseminasi-pkm.schema';

const TRIDHARMA_ID = '11111111-1111-4111-8111-111111111111';
const YEAR_ID = '22222222-2222-4222-8222-222222222222';

describe('diseminasiPkmSchema', () => {
  it('accepts a draft with PkM and Tahun Akademik only, Diseminasi Hasil PkM and Bentuk left out', () => {
    const result = diseminasiPkmSchema.safeParse({ intent: 'draft', tridharmaId: TRIDHARMA_ID, academicYearId: YEAR_ID });

    expect(result.success).toBe(true);
    if (!result.success) return;
    expect(result.data).toMatchObject({ lingkup: null, bentuk: null });
  });

  it('refuses a draft with no PkM picked', () => {
    const result = diseminasiPkmSchema.safeParse({ intent: 'draft', academicYearId: YEAR_ID });

    expect(result.success).toBe(false);
    if (result.success) return;
    expect(result.error.issues.some((issue) => issue.path[0] === 'tridharmaId')).toBe(true);
  });

  it('refuses a draft with no Tahun Akademik picked', () => {
    const result = diseminasiPkmSchema.safeParse({ intent: 'draft', tridharmaId: TRIDHARMA_ID });

    expect(result.success).toBe(false);
    if (result.success) return;
    expect(result.error.issues.some((issue) => issue.path[0] === 'academicYearId')).toBe(true);
  });

  it('allows lingkup to stay blank on a draft', () => {
    const result = diseminasiPkmSchema.safeParse({ intent: 'draft', tridharmaId: TRIDHARMA_ID, academicYearId: YEAR_ID, lingkup: '' });

    expect(result.success).toBe(true);
    if (!result.success) return;
    expect(result.data.lingkup).toBeNull();
  });

  it('requires lingkup only on submit', () => {
    const draft = diseminasiPkmSchema.safeParse({ intent: 'draft', tridharmaId: TRIDHARMA_ID, academicYearId: YEAR_ID });
    expect(draft.success).toBe(true);

    const submit = diseminasiPkmSchema.safeParse({ intent: 'submit', tridharmaId: TRIDHARMA_ID, academicYearId: YEAR_ID });
    expect(submit.success).toBe(false);
    if (submit.success) return;
    expect(submit.error.issues.some((issue) => issue.path[0] === 'lingkup')).toBe(true);
  });

  it('accepts a full submit with lingkup and bentuk set', () => {
    const result = diseminasiPkmSchema.safeParse({ intent: 'submit', tridharmaId: TRIDHARMA_ID, academicYearId: YEAR_ID, lingkup: 'N', bentuk: 'Seminar nasional' });

    expect(result.success).toBe(true);
    if (!result.success) return;
    expect(result.data).toMatchObject({ lingkup: 'N', bentuk: 'Seminar nasional' });
  });
});
