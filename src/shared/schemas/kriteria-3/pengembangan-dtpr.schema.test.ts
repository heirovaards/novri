import { describe, expect, it } from 'vitest';
import { pengembanganDtprSchema } from './pengembangan-dtpr.schema';

const DOSEN_ID = '11111111-1111-4111-8111-111111111111';
const JENIS_ID = '22222222-2222-4222-8222-222222222222';
const YEAR_ID = '33333333-3333-4333-8333-333333333333';

const COMPLETE = {
  intent: 'submit' as const,
  dosenId: DOSEN_ID,
  academicYearId: YEAR_ID,
  jenisId: JENIS_ID,
};

describe('pengembanganDtprSchema', () => {
  it('accepts a complete record for submit', () => {
    expect(pengembanganDtprSchema.safeParse(COMPLETE).success).toBe(true);
  });

  it('saves a draft from Nama DTPR and Tahun Akademik alone: both are ID fields required unconditionally', () => {
    const result = pengembanganDtprSchema.safeParse({ intent: 'draft', dosenId: DOSEN_ID, academicYearId: YEAR_ID });
    expect(result.success).toBe(true);
    if (result.success) expect(result.data).toMatchObject({ jenisId: null, keterangan: null });
  });

  it('rejects a missing or malformed Nama DTPR or Tahun Akademik on draft', () => {
    expect(pengembanganDtprSchema.safeParse({ intent: 'draft', academicYearId: YEAR_ID }).success).toBe(false);
    expect(pengembanganDtprSchema.safeParse({ intent: 'draft', dosenId: DOSEN_ID }).success).toBe(false);
    expect(pengembanganDtprSchema.safeParse({ intent: 'draft', dosenId: 'not-a-uuid', academicYearId: YEAR_ID }).success).toBe(false);
  });

  it('requires Jenis Pengembangan DTPR only on submit, unlike Nama DTPR/Tahun Akademik', () => {
    const draft = pengembanganDtprSchema.safeParse({ intent: 'draft', dosenId: DOSEN_ID, academicYearId: YEAR_ID });
    expect(draft.success).toBe(true);

    const submit = pengembanganDtprSchema.safeParse({ intent: 'submit', dosenId: DOSEN_ID, academicYearId: YEAR_ID });
    expect(submit.success).toBe(false);
    if (submit.success) return;
    expect(submit.error.issues.map((issue) => issue.path.join('.'))).toContain('jenisId');
  });

  it('turns a blank Keterangan into null and defaults buktiFileIds and warningNotes', () => {
    const result = pengembanganDtprSchema.safeParse({ intent: 'draft', dosenId: DOSEN_ID, academicYearId: YEAR_ID, keterangan: '' });
    expect(result.success).toBe(true);
    if (result.success) expect(result.data).toMatchObject({ keterangan: null, buktiFileIds: [], warningNotes: {} });
  });

  it('accepts a filled Keterangan', () => {
    const result = pengembanganDtprSchema.safeParse({ ...COMPLETE, keterangan: 'Tugas belajar S3' });
    expect(result.success).toBe(true);
    if (result.success) expect(result.data.keterangan).toBe('Tugas belajar S3');
  });
});
