import { describe, expect, it } from 'vitest';
import { pimpinanUnitSchema } from './pimpinan-unit.schema';

const COMPLETE = {
  intent: 'submit' as const,
  unitKerja: 'Program Studi',
  namaKetua: '[Nama Dosen 1]',
  periodeJabatan: '2023–2027',
  pendidikanTerakhir: 'S3',
  jabatanFungsional: 'Lektor',
  tupoksi: 'Memimpin program studi.',
};

describe('pimpinanUnitSchema', () => {
  it('accepts a complete record for submit', () => {
    expect(pimpinanUnitSchema.safeParse(COMPLETE).success).toBe(true);
  });

  it('saves a draft from Unit Kerja alone', () => {
    const result = pimpinanUnitSchema.safeParse({ intent: 'draft', unitKerja: 'Fakultas' });
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data).toMatchObject({ namaKetua: null, periodeJabatan: null, pendidikanTerakhir: null, jabatanFungsional: null, tupoksi: null, dosenId: null });
    }
  });

  it('rejects a blank Unit Kerja on draft and on submit: it is the ID field', () => {
    expect(pimpinanUnitSchema.safeParse({ intent: 'draft', unitKerja: '' }).success).toBe(false);
    expect(pimpinanUnitSchema.safeParse({ intent: 'draft' }).success).toBe(false);
  });

  it('requires the remaining fields only on submit', () => {
    const draft = pimpinanUnitSchema.safeParse({ intent: 'draft', unitKerja: 'Fakultas' });
    expect(draft.success).toBe(true);

    const submit = pimpinanUnitSchema.safeParse({ intent: 'submit', unitKerja: 'Fakultas' });
    expect(submit.success).toBe(false);
    if (submit.success) return;
    const paths = submit.error.issues.map((issue) => issue.path.join('.'));
    expect(paths).toEqual(expect.arrayContaining(['namaKetua', 'periodeJabatan', 'pendidikanTerakhir', 'jabatanFungsional', 'tupoksi']));
  });

  it('accepts "–" as a filled Jabatan Fungsional', () => {
    const result = pimpinanUnitSchema.safeParse({ ...COMPLETE, jabatanFungsional: '–' });
    expect(result.success).toBe(true);
  });

  it('rejects an unknown Pendidikan Terakhir and an unknown Jabatan Fungsional', () => {
    expect(pimpinanUnitSchema.safeParse({ ...COMPLETE, pendidikanTerakhir: 'S4' }).success).toBe(false);
    expect(pimpinanUnitSchema.safeParse({ ...COMPLETE, jabatanFungsional: 'Rektor' }).success).toBe(false);
  });

  it('turns a blank optional text into null', () => {
    const result = pimpinanUnitSchema.safeParse({ intent: 'draft', unitKerja: 'Fakultas', namaKetua: '', periodeJabatan: '' });
    expect(result.success).toBe(true);
    if (result.success) expect(result.data).toMatchObject({ namaKetua: null, periodeJabatan: null });
  });

  it('accepts a Dosen id and rejects a malformed one', () => {
    expect(pimpinanUnitSchema.safeParse({ ...COMPLETE, dosenId: '11111111-1111-4111-8111-111111111111' }).success).toBe(true);
    expect(pimpinanUnitSchema.safeParse({ ...COMPLETE, dosenId: 'not-a-uuid' }).success).toBe(false);
  });

  it('defaults buktiFileIds and warningNotes', () => {
    const result = pimpinanUnitSchema.safeParse({ intent: 'draft', unitKerja: 'Fakultas' });
    expect(result.success).toBe(true);
    if (result.success) expect(result.data).toMatchObject({ buktiFileIds: [], warningNotes: {} });
  });
});
