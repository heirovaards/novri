import { describe, expect, it } from 'vitest';
import { computeTotalMahasiswaAktif } from './compute-total-mahasiswa-aktif';

const complete = { aktifRegDiterima: 40, aktifRegAfirmasi: 3, aktifRegKk: 2, aktifRplDiterima: 5, aktifRplAfirmasi: 0, aktifRplKk: 0 };

describe('computeTotalMahasiswaAktif', () => {
  it('sums the six columns', () => {
    expect(computeTotalMahasiswaAktif(complete)).toBe(50);
  });

  it('counts Afirmasi and Kebutuhan Khusus separately from Diterima, per A-01', () => {
    expect(computeTotalMahasiswaAktif({ aktifRegDiterima: 40, aktifRegAfirmasi: 3, aktifRegKk: 2, aktifRplDiterima: 0, aktifRplAfirmasi: 0, aktifRplKk: 0 })).toBe(45);
  });

  it('returns null when every column is absent, rather than 0', () => {
    expect(computeTotalMahasiswaAktif({ aktifRegDiterima: null, aktifRegAfirmasi: null, aktifRegKk: null, aktifRplDiterima: null, aktifRplAfirmasi: null, aktifRplKk: null })).toBeNull();
  });

  it('treats a missing column as 0 once at least one column is present', () => {
    expect(computeTotalMahasiswaAktif({ ...complete, aktifRplAfirmasi: undefined, aktifRplKk: '' })).toBe(computeTotalMahasiswaAktif(complete)!);
  });

  it('accepts string input the same as numeric input', () => {
    expect(computeTotalMahasiswaAktif({ ...complete, aktifRegDiterima: '40' })).toBe(50);
  });
});
