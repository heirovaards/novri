import { describe, expect, it } from 'vitest';
import { rekognisiLulusanSchema } from './rekognisi-lulusan.schema';

const REF_ID = '11111111-1111-4111-8111-111111111111';

describe('rekognisiLulusanSchema', () => {
  it('accepts a draft identified by a reference option and a Jenis Pengakuan, with blank years', () => {
    const result = rekognisiLulusanSchema.safeParse({ intent: 'draft', sumberId: REF_ID, jenisPengakuan: 'Juara Kompetisi Nasional' });

    expect(result.success).toBe(true);
    if (!result.success) return;
    expect(result.data).toMatchObject({ sumberId: REF_ID, sumberCustom: null, jenisPengakuan: 'Juara Kompetisi Nasional', years: {} });
  });

  it('accepts a draft identified by "Lainnya" free text alone', () => {
    const result = rekognisiLulusanSchema.safeParse({ intent: 'draft', sumberCustom: 'Komunitas Alumni', jenisPengakuan: 'Penghargaan Komunitas' });

    expect(result.success).toBe(true);
    if (!result.success) return;
    expect(result.data).toMatchObject({ sumberId: null, sumberCustom: 'Komunitas Alumni' });
  });

  it('refuses a row with neither a reference option nor a custom label, even as a draft', () => {
    const result = rekognisiLulusanSchema.safeParse({ intent: 'draft', jenisPengakuan: 'Juara Kompetisi Nasional' });

    expect(result.success).toBe(false);
    if (result.success) return;
    expect(result.error.issues.some((issue) => issue.path[0] === 'sumberId')).toBe(true);
  });

  it('refuses a row carrying both a reference option and a custom label', () => {
    const result = rekognisiLulusanSchema.safeParse({ intent: 'draft', sumberId: REF_ID, sumberCustom: 'Komunitas Alumni', jenisPengakuan: 'Juara' });

    expect(result.success).toBe(false);
    if (result.success) return;
    expect(result.error.issues.some((issue) => issue.path[0] === 'sumberCustom')).toBe(true);
  });

  it('refuses a blank Jenis Pengakuan Lulusan, even as a draft', () => {
    const result = rekognisiLulusanSchema.safeParse({ intent: 'draft', sumberId: REF_ID, jenisPengakuan: '' });

    expect(result.success).toBe(false);
    if (result.success) return;
    expect(result.error.issues.some((issue) => issue.path[0] === 'jenisPengakuan')).toBe(true);
  });

  it('treats blank-string sumber inputs the same as absent ones', () => {
    const result = rekognisiLulusanSchema.safeParse({ intent: 'draft', sumberId: '', sumberCustom: '', jenisPengakuan: 'Juara' });

    expect(result.success).toBe(false);
  });

  it('allows every year to stay blank on a draft', () => {
    const result = rekognisiLulusanSchema.safeParse({ intent: 'draft', sumberId: REF_ID, jenisPengakuan: 'Juara', years: { [REF_ID]: null } });

    expect(result.success).toBe(true);
  });

  it('requires every given year to carry a number on submit, 0 included', () => {
    const blank = rekognisiLulusanSchema.safeParse({ intent: 'submit', sumberId: REF_ID, jenisPengakuan: 'Juara', years: { [REF_ID]: null } });
    expect(blank.success).toBe(false);

    const zero = rekognisiLulusanSchema.safeParse({ intent: 'submit', sumberId: REF_ID, jenisPengakuan: 'Juara', years: { [REF_ID]: 0 } });
    expect(zero.success).toBe(true);
  });

  it('requires at least one year on submit', () => {
    const result = rekognisiLulusanSchema.safeParse({ intent: 'submit', sumberId: REF_ID, jenisPengakuan: 'Juara', years: {} });

    expect(result.success).toBe(false);
  });
});
