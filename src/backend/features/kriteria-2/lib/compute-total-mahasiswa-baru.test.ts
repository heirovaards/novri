import { describe, expect, it } from 'vitest';
import { computeTotalMahasiswaBaru } from './compute-total-mahasiswa-baru';

const complete = { baruRegDiterima: 10, baruRegAfirmasi: 2, baruRegKk: 1, baruRplDiterima: 3, baruRplAfirmasi: 0, baruRplKk: 0 };

describe('computeTotalMahasiswaBaru', () => {
  it('sums the six columns', () => {
    expect(computeTotalMahasiswaBaru(complete)).toBe(16);
  });

  it('counts Afirmasi and Kebutuhan Khusus separately from Diterima, per A-01', () => {
    expect(computeTotalMahasiswaBaru({ baruRegDiterima: 10, baruRegAfirmasi: 2, baruRegKk: 1, baruRplDiterima: 0, baruRplAfirmasi: 0, baruRplKk: 0 })).toBe(13);
  });

  it('returns null when every column is absent, rather than 0', () => {
    expect(computeTotalMahasiswaBaru({ baruRegDiterima: null, baruRegAfirmasi: null, baruRegKk: null, baruRplDiterima: null, baruRplAfirmasi: null, baruRplKk: null })).toBeNull();
  });

  it('treats a missing column as 0 once at least one column is present', () => {
    expect(computeTotalMahasiswaBaru({ ...complete, baruRplAfirmasi: undefined, baruRplKk: '' })).toBe(computeTotalMahasiswaBaru(complete)!);
  });

  it('accepts string input the same as numeric input', () => {
    expect(computeTotalMahasiswaBaru({ ...complete, baruRegDiterima: '10' })).toBe(16);
  });
});
