import { describe, expect, it } from 'vitest';
import { validateDosenImportRow } from './validate-dosen-import-row';

const VALID_ROW = { NIDN: '12345678', Nama: 'Dr. Contoh', 'Pendidikan Terakhir': 'S3', 'Jabatan Fungsional': 'Lektor', 'DTPR pada TS': 'Y', 'Jabatan Struktural': '' };

function context(overrides: Partial<{ existingNidns: Set<string>; seenNidns: Set<string>; jabatanStrukturalByLabel: Map<string, string> }> = {}) {
  return {
    existingNidns: overrides.existingNidns ?? new Set<string>(),
    seenNidns: overrides.seenNidns ?? new Set<string>(),
    jabatanStrukturalByLabel: overrides.jabatanStrukturalByLabel ?? new Map<string, string>(),
  };
}

describe('validateDosenImportRow', () => {
  it('accepts a valid row', () => {
    const result = validateDosenImportRow(VALID_ROW, 2, context());
    expect(result.outcome).toBe('valid');
    expect(result.issues).toEqual([]);
  });

  it('rejects an invalid NIDN', () => {
    const result = validateDosenImportRow({ ...VALID_ROW, NIDN: '123' }, 2, context());
    expect(result.outcome).toBe('error');
    expect(result.issues.some((issue) => issue.column === 'NIDN')).toBe(true);
  });

  it('rejects a missing name', () => {
    const result = validateDosenImportRow({ ...VALID_ROW, Nama: '' }, 2, context());
    expect(result.outcome).toBe('error');
    expect(result.issues.some((issue) => issue.column === 'Nama')).toBe(true);
  });

  it('rejects an invalid Pendidikan Terakhir', () => {
    const result = validateDosenImportRow({ ...VALID_ROW, 'Pendidikan Terakhir': 'S4' }, 2, context());
    expect(result.outcome).toBe('error');
    expect(result.issues.some((issue) => issue.column === 'Pendidikan Terakhir')).toBe(true);
  });

  it('rejects an invalid Jabatan Fungsional', () => {
    const result = validateDosenImportRow({ ...VALID_ROW, 'Jabatan Fungsional': 'Profesor' }, 2, context());
    expect(result.outcome).toBe('error');
    expect(result.issues.some((issue) => issue.column === 'Jabatan Fungsional')).toBe(true);
  });

  it('rejects an unknown Jabatan Struktural label', () => {
    const result = validateDosenImportRow({ ...VALID_ROW, 'Jabatan Struktural': 'Jabatan Tidak Ada' }, 2, context());
    expect(result.outcome).toBe('error');
    expect(result.issues.some((issue) => issue.column === 'Jabatan Struktural')).toBe(true);
  });

  it('accepts a known Jabatan Struktural label case-insensitively', () => {
    const ctx = context({ jabatanStrukturalByLabel: new Map([['ketua ps', 'opt-1']]) });
    const result = validateDosenImportRow({ ...VALID_ROW, 'Jabatan Struktural': 'KETUA PS' }, 2, ctx);
    expect(result.outcome).toBe('valid');
  });

  it('flags a duplicate NIDN within the same file as an error', () => {
    const ctx = context({ seenNidns: new Set(['12345678']) });
    const result = validateDosenImportRow(VALID_ROW, 3, ctx);
    expect(result.outcome).toBe('error');
    expect(result.issues[0]?.message).toContain('baris lain di file ini');
  });

  it('flags a NIDN that already exists in the database as a duplicate', () => {
    const ctx = context({ existingNidns: new Set(['12345678']) });
    const result = validateDosenImportRow(VALID_ROW, 2, ctx);
    expect(result.outcome).toBe('duplicate');
    expect(result.data).toBeDefined();
  });

  it('parses DTPR pada TS case-insensitively', () => {
    const result = validateDosenImportRow({ ...VALID_ROW, 'DTPR pada TS': 'n' }, 2, context());
    expect(result.outcome).toBe('valid');
    expect(result.data?.isDtpr).toBe(false);
  });
});
