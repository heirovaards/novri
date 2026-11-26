import { describe, expect, it } from 'vitest';
import { kualifikasiTendikSchema } from './kualifikasi-tendik.schema';

const JENIS_ID = '11111111-1111-4111-8111-111111111111';

const COMPLETE = {
  intent: 'submit' as const,
  jenisId: JENIS_ID,
  nS3: 0,
  nS2: 1,
  nS1: 2,
  nD4: 0,
  nD3: 0,
  nD2: 0,
  nD1: 0,
  nSma: 1,
  unitKerja: 'Perpustakaan',
};

describe('kualifikasiTendikSchema', () => {
  it('accepts a complete record for submit', () => {
    expect(kualifikasiTendikSchema.safeParse(COMPLETE).success).toBe(true);
  });

  it('saves a draft from Jenis Tenaga Kependidikan alone: it is the ID field', () => {
    const result = kualifikasiTendikSchema.safeParse({ intent: 'draft', jenisId: JENIS_ID });
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data).toMatchObject({ nS3: null, nS2: null, nS1: null, nD4: null, nD3: null, nD2: null, nD1: null, nSma: null, unitKerja: null });
    }
  });

  it('rejects a missing or malformed Jenis Tenaga Kependidikan on draft and on submit', () => {
    expect(kualifikasiTendikSchema.safeParse({ intent: 'draft' }).success).toBe(false);
    expect(kualifikasiTendikSchema.safeParse({ intent: 'draft', jenisId: 'not-a-uuid' }).success).toBe(false);
  });

  it('requires the eight education counts and Unit Kerja only on submit', () => {
    const draft = kualifikasiTendikSchema.safeParse({ intent: 'draft', jenisId: JENIS_ID });
    expect(draft.success).toBe(true);

    const submit = kualifikasiTendikSchema.safeParse({ intent: 'submit', jenisId: JENIS_ID });
    expect(submit.success).toBe(false);
    if (submit.success) return;
    const paths = submit.error.issues.map((issue) => issue.path.join('.'));
    expect(paths).toEqual(expect.arrayContaining(['nS3', 'nS2', 'nS1', 'nD4', 'nD3', 'nD2', 'nD1', 'nSma', 'unitKerja']));
  });

  it('accepts 0 as a filled count on submit (PRD §8.9: "0 allowed")', () => {
    const result = kualifikasiTendikSchema.safeParse({ ...COMPLETE, nS3: 0, nS2: 0, nS1: 0, nD4: 0, nD3: 0, nD2: 0, nD1: 0, nSma: 0 });
    expect(result.success).toBe(true);
  });

  it('rejects a blank count as distinct from 0 on submit', () => {
    const result = kualifikasiTendikSchema.safeParse({ ...COMPLETE, nSma: '' });
    expect(result.success).toBe(false);
    if (result.success) return;
    expect(result.error.issues.map((issue) => issue.path.join('.'))).toContain('nSma');
  });

  it('rejects a negative count and a non-integer count', () => {
    expect(kualifikasiTendikSchema.safeParse({ ...COMPLETE, nS3: -1 }).success).toBe(false);
    expect(kualifikasiTendikSchema.safeParse({ ...COMPLETE, nS3: 1.5 }).success).toBe(false);
  });

  it('turns a blank Unit Kerja into null and defaults buktiFileIds and warningNotes', () => {
    const result = kualifikasiTendikSchema.safeParse({ intent: 'draft', jenisId: JENIS_ID, unitKerja: '' });
    expect(result.success).toBe(true);
    if (result.success) expect(result.data).toMatchObject({ unitKerja: null, buktiFileIds: [], warningNotes: {} });
  });
});
