import { describe, expect, it } from 'vitest';
import { dosenSchema } from './dosen.schema';

const VALID = { nidn: '12345678', nama: 'Dr. Contoh', pendidikanTerakhir: 'S3', jabatanFungsional: 'Lektor', yearStatuses: [] };

describe('dosenSchema', () => {
  it('accepts a valid record', () => {
    expect(dosenSchema.safeParse(VALID).success).toBe(true);
  });

  it('accepts a 16-digit NIDN', () => {
    expect(dosenSchema.safeParse({ ...VALID, nidn: '1234567890123456' }).success).toBe(true);
  });

  it('rejects an NIDN shorter than 8 digits', () => {
    expect(dosenSchema.safeParse({ ...VALID, nidn: '1234567' }).success).toBe(false);
  });

  it('rejects an NIDN longer than 16 digits', () => {
    expect(dosenSchema.safeParse({ ...VALID, nidn: '12345678901234567' }).success).toBe(false);
  });

  it('rejects a non-numeric NIDN', () => {
    expect(dosenSchema.safeParse({ ...VALID, nidn: '1234567A' }).success).toBe(false);
  });

  it('rejects an empty name', () => {
    expect(dosenSchema.safeParse({ ...VALID, nama: '' }).success).toBe(false);
  });

  it('allows null pendidikanTerakhir and jabatanFungsional', () => {
    expect(dosenSchema.safeParse({ ...VALID, pendidikanTerakhir: null, jabatanFungsional: null }).success).toBe(true);
  });

  it('rejects an invalid pendidikanTerakhir value', () => {
    expect(dosenSchema.safeParse({ ...VALID, pendidikanTerakhir: 'S4' }).success).toBe(false);
  });

  it('defaults yearStatuses to an empty array when omitted', () => {
    const result = dosenSchema.safeParse({ nidn: VALID.nidn, nama: VALID.nama });
    expect(result.success).toBe(true);
    if (result.success) expect(result.data.yearStatuses).toEqual([]);
  });

  it('accepts yearStatuses entries', () => {
    const result = dosenSchema.safeParse({
      ...VALID,
      yearStatuses: [{ academicYearId: '11111111-1111-4111-8111-111111111111', isDtpr: true, jabatanStrukturalId: null }],
    });
    expect(result.success).toBe(true);
  });
});
