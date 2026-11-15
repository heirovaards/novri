import { describe, expect, it } from 'vitest';
import { validateMahasiswaImportRow } from './validate-mahasiswa-import-row';

const VALID_ROW = { NIM: '231010001', Nama: 'Mahasiswa Contoh', Angkatan: '2023', Jalur: 'Reguler', Afirmasi: 'N', 'Kebutuhan Khusus': 'N', Status: 'Aktif' };

function context(overrides: Partial<{ existingNims: Set<string>; seenNims: Set<string>; academicYearByStartYear: Map<number, string> }> = {}) {
  return {
    existingNims: overrides.existingNims ?? new Set<string>(),
    seenNims: overrides.seenNims ?? new Set<string>(),
    academicYearByStartYear: overrides.academicYearByStartYear ?? new Map<number, string>([[2023, 'year-2023']]),
  };
}

describe('validateMahasiswaImportRow', () => {
  it('accepts a valid row', () => {
    const result = validateMahasiswaImportRow(VALID_ROW, 2, context());
    expect(result.outcome).toBe('valid');
    expect(result.data?.angkatanYearId).toBe('year-2023');
  });

  it('rejects an NIM shorter than 6 characters', () => {
    const result = validateMahasiswaImportRow({ ...VALID_ROW, NIM: '123' }, 2, context());
    expect(result.outcome).toBe('error');
    expect(result.issues.some((issue) => issue.column === 'NIM')).toBe(true);
  });

  it('rejects a missing name', () => {
    const result = validateMahasiswaImportRow({ ...VALID_ROW, Nama: '' }, 2, context());
    expect(result.outcome).toBe('error');
    expect(result.issues.some((issue) => issue.column === 'Nama')).toBe(true);
  });

  it('rejects a non-numeric Angkatan', () => {
    const result = validateMahasiswaImportRow({ ...VALID_ROW, Angkatan: 'abcd' }, 2, context());
    expect(result.outcome).toBe('error');
    expect(result.issues.some((issue) => issue.column === 'Angkatan')).toBe(true);
  });

  it('rejects an Angkatan not in the reference list', () => {
    const result = validateMahasiswaImportRow({ ...VALID_ROW, Angkatan: '1999' }, 2, context());
    expect(result.outcome).toBe('error');
    expect(result.issues.some((issue) => issue.column === 'Angkatan')).toBe(true);
  });

  it('rejects an invalid Jalur', () => {
    const result = validateMahasiswaImportRow({ ...VALID_ROW, Jalur: 'Mandiri' }, 2, context());
    expect(result.outcome).toBe('error');
    expect(result.issues.some((issue) => issue.column === 'Jalur')).toBe(true);
  });

  it('accepts RPL case-insensitively', () => {
    const result = validateMahasiswaImportRow({ ...VALID_ROW, Jalur: 'rpl' }, 2, context());
    expect(result.outcome).toBe('valid');
    expect(result.data?.jalur).toBe('rpl');
  });

  it('rejects an invalid Status', () => {
    const result = validateMahasiswaImportRow({ ...VALID_ROW, Status: 'Tidak Dikenal' }, 2, context());
    expect(result.outcome).toBe('error');
    expect(result.issues.some((issue) => issue.column === 'Status')).toBe(true);
  });

  it('flags a duplicate NIM within the same file as an error', () => {
    const ctx = context({ seenNims: new Set(['231010001']) });
    const result = validateMahasiswaImportRow(VALID_ROW, 3, ctx);
    expect(result.outcome).toBe('error');
    expect(result.issues[0]?.message).toContain('baris lain di file ini');
  });

  it('flags an NIM that already exists in the database as a duplicate', () => {
    const ctx = context({ existingNims: new Set(['231010001']) });
    const result = validateMahasiswaImportRow(VALID_ROW, 2, ctx);
    expect(result.outcome).toBe('duplicate');
    expect(result.data).toBeDefined();
  });
});
