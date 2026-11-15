import { describe, expect, it } from 'vitest';
import { archiveMasterRecordSchema } from './archive-master-record.schema';

const VALID = { master: 'dosen', id: '11111111-1111-4111-8111-111111111111', archived: true };

describe('archiveMasterRecordSchema', () => {
  it('accepts a valid record for each master type', () => {
    const masters = ['dosen', 'mahasiswa', 'mitra', 'mata_kuliah', 'profil_lulusan', 'cpl', 'cpmk'];
    for (const master of masters) {
      expect(archiveMasterRecordSchema.safeParse({ ...VALID, master }).success).toBe(true);
    }
  });

  it('rejects an unknown master type', () => {
    expect(archiveMasterRecordSchema.safeParse({ ...VALID, master: 'unknown' }).success).toBe(false);
  });

  it('rejects a non-uuid id', () => {
    expect(archiveMasterRecordSchema.safeParse({ ...VALID, id: 'not-a-uuid' }).success).toBe(false);
  });

  it('rejects a missing archived flag', () => {
    const { archived, ...rest } = VALID;
    void archived;
    expect(archiveMasterRecordSchema.safeParse(rest).success).toBe(false);
  });
});
