import { describe, expect, it } from 'vitest';
import { mahasiswaSchema } from './mahasiswa.schema';

const VALID = {
  nim: '231010001',
  nama: 'Mahasiswa Contoh',
  angkatanYearId: '11111111-1111-4111-8111-111111111111',
  jalur: 'reguler',
  status: 'aktif',
};

describe('mahasiswaSchema', () => {
  it('accepts a valid record', () => {
    expect(mahasiswaSchema.safeParse(VALID).success).toBe(true);
  });

  it('rejects an NIM shorter than 6 characters', () => {
    expect(mahasiswaSchema.safeParse({ ...VALID, nim: '12345' }).success).toBe(false);
  });

  it('rejects an NIM longer than 20 characters', () => {
    expect(mahasiswaSchema.safeParse({ ...VALID, nim: '1'.repeat(21) }).success).toBe(false);
  });

  it('rejects an invalid jalur', () => {
    expect(mahasiswaSchema.safeParse({ ...VALID, jalur: 'mandiri' }).success).toBe(false);
  });

  it('rejects an invalid status', () => {
    expect(mahasiswaSchema.safeParse({ ...VALID, status: 'tidak_aktif' }).success).toBe(false);
  });

  it('defaults isAfirmasi and isKebutuhanKhusus to false', () => {
    const result = mahasiswaSchema.safeParse(VALID);
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.isAfirmasi).toBe(false);
      expect(result.data.isKebutuhanKhusus).toBe(false);
    }
  });

  it('requires angkatanYearId to be a uuid', () => {
    expect(mahasiswaSchema.safeParse({ ...VALID, angkatanYearId: 'not-a-uuid' }).success).toBe(false);
  });
});
