import { describe, expect, it } from 'vitest';
import { asalMahasiswaSchema } from './asal-mahasiswa.schema';

const YEAR_ID = '11111111-1111-4111-8111-111111111111';

describe('asalMahasiswaSchema', () => {
  it('accepts a draft with only the category, rincian and years blank', () => {
    const result = asalMahasiswaSchema.safeParse({ intent: 'draft', kategori: 'kota_sama' });

    expect(result.success).toBe(true);
    if (!result.success) return;
    expect(result.data).toMatchObject({ kategori: 'kota_sama', rincian: null, years: {} });
  });

  it('refuses a category outside the six-value enum', () => {
    const result = asalMahasiswaSchema.safeParse({ intent: 'draft', kategori: 'luar_negeri' });

    expect(result.success).toBe(false);
  });

  it('refuses a draft with no category at all', () => {
    const result = asalMahasiswaSchema.safeParse({ intent: 'draft' });

    expect(result.success).toBe(false);
    if (result.success) return;
    expect(result.error.issues.some((issue) => issue.path[0] === 'kategori')).toBe(true);
  });

  it('treats a blank rincian the same as absent', () => {
    const result = asalMahasiswaSchema.safeParse({ intent: 'draft', kategori: 'kota_sama', rincian: '' });

    expect(result.success).toBe(true);
    if (!result.success) return;
    expect(result.data.rincian).toBeNull();
  });

  it('allows every year to stay blank on a draft', () => {
    const result = asalMahasiswaSchema.safeParse({ intent: 'draft', kategori: 'kota_sama', years: { [YEAR_ID]: null } });

    expect(result.success).toBe(true);
  });

  it('requires every given year to carry a number on submit, 0 included', () => {
    const blank = asalMahasiswaSchema.safeParse({ intent: 'submit', kategori: 'kota_sama', years: { [YEAR_ID]: null } });
    expect(blank.success).toBe(false);

    const zero = asalMahasiswaSchema.safeParse({ intent: 'submit', kategori: 'kota_sama', years: { [YEAR_ID]: 0 } });
    expect(zero.success).toBe(true);
  });

  it('requires at least one year on submit', () => {
    const result = asalMahasiswaSchema.safeParse({ intent: 'submit', kategori: 'kota_sama', years: {} });

    expect(result.success).toBe(false);
  });
});
