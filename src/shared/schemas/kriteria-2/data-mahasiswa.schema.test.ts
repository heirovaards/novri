import { describe, expect, it } from 'vitest';
import { dataMahasiswaSchema } from './data-mahasiswa.schema';

const YEAR_ID = '11111111-1111-4111-8111-111111111111';

const COMPLETE = {
  intent: 'submit' as const,
  academicYearId: YEAR_ID,
  dayaTampung: 100,
  pendaftar: 90,
  pendaftarAfirmasi: 5,
  pendaftarKk: 1,
  baruRegDiterima: 60,
  baruRegAfirmasi: 4,
  baruRegKk: 1,
  baruRplDiterima: 2,
  baruRplAfirmasi: 0,
  baruRplKk: 0,
  aktifRegDiterima: 200,
  aktifRegAfirmasi: 10,
  aktifRegKk: 2,
  aktifRplDiterima: 5,
  aktifRplAfirmasi: 0,
  aktifRplKk: 0,
};

const REQUIRED_ON_SUBMIT_KEYS = [
  'dayaTampung',
  'pendaftar',
  'pendaftarAfirmasi',
  'pendaftarKk',
  'baruRegDiterima',
  'baruRegAfirmasi',
  'baruRegKk',
  'baruRplDiterima',
  'baruRplAfirmasi',
  'baruRplKk',
  'aktifRegDiterima',
  'aktifRegAfirmasi',
  'aktifRegKk',
  'aktifRplDiterima',
  'aktifRplAfirmasi',
  'aktifRplKk',
];

describe('dataMahasiswaSchema', () => {
  it('accepts a complete record for submit', () => {
    expect(dataMahasiswaSchema.safeParse(COMPLETE).success).toBe(true);
  });

  it('saves a draft from Tahun Akademik alone: it is the card the user picked, not a reportable field', () => {
    const result = dataMahasiswaSchema.safeParse({ intent: 'draft', academicYearId: YEAR_ID });
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data).toMatchObject({
        dayaTampung: null,
        pendaftar: null,
        pendaftarAfirmasi: null,
        pendaftarKk: null,
        baruRegDiterima: null,
        aktifRplKk: null,
      });
    }
  });

  it('rejects a missing or malformed Tahun Akademik on draft and on submit', () => {
    expect(dataMahasiswaSchema.safeParse({ intent: 'draft' }).success).toBe(false);
    expect(dataMahasiswaSchema.safeParse({ intent: 'draft', academicYearId: 'not-a-uuid' }).success).toBe(false);
  });

  it('requires all sixteen counts only on submit', () => {
    const draft = dataMahasiswaSchema.safeParse({ intent: 'draft', academicYearId: YEAR_ID });
    expect(draft.success).toBe(true);

    const submit = dataMahasiswaSchema.safeParse({ intent: 'submit', academicYearId: YEAR_ID });
    expect(submit.success).toBe(false);
    if (submit.success) return;
    const paths = submit.error.issues.map((issue) => issue.path.join('.'));
    expect(paths).toEqual(expect.arrayContaining(REQUIRED_ON_SUBMIT_KEYS));
  });

  it('accepts 0 as a filled count on submit', () => {
    const result = dataMahasiswaSchema.safeParse({
      ...COMPLETE,
      pendaftarAfirmasi: 0,
      pendaftarKk: 0,
      baruRegAfirmasi: 0,
      baruRegKk: 0,
      baruRplDiterima: 0,
      baruRplAfirmasi: 0,
      baruRplKk: 0,
      aktifRplAfirmasi: 0,
      aktifRplKk: 0,
    });
    expect(result.success).toBe(true);
  });

  it('rejects a blank count as distinct from 0 on submit', () => {
    const result = dataMahasiswaSchema.safeParse({ ...COMPLETE, dayaTampung: '' });
    expect(result.success).toBe(false);
    if (result.success) return;
    expect(result.error.issues.map((issue) => issue.path.join('.'))).toContain('dayaTampung');
  });

  it('rejects a negative count and a non-integer count', () => {
    expect(dataMahasiswaSchema.safeParse({ ...COMPLETE, pendaftar: -1 }).success).toBe(false);
    expect(dataMahasiswaSchema.safeParse({ ...COMPLETE, pendaftar: 1.5 }).success).toBe(false);
  });

  it('defaults buktiFileIds and warningNotes', () => {
    const result = dataMahasiswaSchema.safeParse({ intent: 'draft', academicYearId: YEAR_ID });
    expect(result.success).toBe(true);
    if (result.success) expect(result.data).toMatchObject({ buktiFileIds: [], warningNotes: {} });
  });
});
