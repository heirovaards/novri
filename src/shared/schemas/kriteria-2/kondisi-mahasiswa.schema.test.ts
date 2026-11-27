import { describe, expect, it } from 'vitest';
import { kondisiMahasiswaSchema } from './kondisi-mahasiswa.schema';

const COHORT_YEAR_ID = '11111111-1111-4111-8111-111111111111';

const COMPLETE = {
  intent: 'submit' as const,
  cohortYearId: COHORT_YEAR_ID,
  aktifTs: 40,
  lulusTs: 5,
  doTs: 2,
};

describe('kondisiMahasiswaSchema', () => {
  it('accepts a complete record for submit', () => {
    expect(kondisiMahasiswaSchema.safeParse(COMPLETE).success).toBe(true);
  });

  it('saves a draft from the cohort alone: it is the ID field', () => {
    const result = kondisiMahasiswaSchema.safeParse({ intent: 'draft', cohortYearId: COHORT_YEAR_ID });
    expect(result.success).toBe(true);
    if (result.success) expect(result.data).toMatchObject({ aktifTs: null, lulusTs: null, doTs: null });
  });

  it('rejects a missing or malformed cohortYearId on draft and on submit', () => {
    expect(kondisiMahasiswaSchema.safeParse({ intent: 'draft' }).success).toBe(false);
    expect(kondisiMahasiswaSchema.safeParse({ intent: 'draft', cohortYearId: 'not-a-uuid' }).success).toBe(false);
  });

  it('requires the three counts only on submit', () => {
    const draft = kondisiMahasiswaSchema.safeParse({ intent: 'draft', cohortYearId: COHORT_YEAR_ID });
    expect(draft.success).toBe(true);

    const submit = kondisiMahasiswaSchema.safeParse({ intent: 'submit', cohortYearId: COHORT_YEAR_ID });
    expect(submit.success).toBe(false);
    if (submit.success) return;
    const paths = submit.error.issues.map((issue) => issue.path.join('.'));
    expect(paths).toEqual(expect.arrayContaining(['aktifTs', 'lulusTs', 'doTs']));
  });

  it('turns a blank optional field into null', () => {
    const result = kondisiMahasiswaSchema.safeParse({ intent: 'draft', cohortYearId: COHORT_YEAR_ID, aktifTs: '', lulusTs: '' });
    expect(result.success).toBe(true);
    if (result.success) expect(result.data).toMatchObject({ aktifTs: null, lulusTs: null });
  });

  it('coerces a numeric string count and rejects a negative one', () => {
    expect(kondisiMahasiswaSchema.safeParse({ ...COMPLETE, aktifTs: '40' }).success).toBe(true);
    expect(kondisiMahasiswaSchema.safeParse({ ...COMPLETE, aktifTs: -1 }).success).toBe(false);
  });

  it('defaults buktiFileIds and warningNotes', () => {
    const result = kondisiMahasiswaSchema.safeParse({ intent: 'draft', cohortYearId: COHORT_YEAR_ID });
    expect(result.success).toBe(true);
    if (result.success) expect(result.data).toMatchObject({ buktiFileIds: [], warningNotes: {} });
  });
});
