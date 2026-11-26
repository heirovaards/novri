import { describe, expect, it } from 'vitest';
import { unitSpmiSchema } from './unit-spmi.schema';

const COMPLETE = {
  intent: 'submit' as const,
  level: 'PS' as const,
  nama: 'Satuan Penjaminan Mutu Internal Program Studi',
  jumlahAuditor: 3,
  certified: 2,
  nonCertified: 1,
  frekuensiPerTahun: 2,
};

describe('unitSpmiSchema', () => {
  it('accepts a complete record for submit', () => {
    expect(unitSpmiSchema.safeParse(COMPLETE).success).toBe(true);
  });

  it('saves a draft from Unit SPMI alone: it is the ID field', () => {
    const result = unitSpmiSchema.safeParse({ intent: 'draft', level: 'PT' });
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data).toMatchObject({ nama: null, jumlahAuditor: null, certified: null, nonCertified: null, frekuensiPerTahun: null, levelCustom: null });
    }
  });

  it('rejects a missing or unknown Unit SPMI on draft and on submit', () => {
    expect(unitSpmiSchema.safeParse({ intent: 'draft' }).success).toBe(false);
    expect(unitSpmiSchema.safeParse({ intent: 'draft', level: 'Kampus' }).success).toBe(false);
  });

  it('requires the remaining fields only on submit', () => {
    const draft = unitSpmiSchema.safeParse({ intent: 'draft', level: 'PS' });
    expect(draft.success).toBe(true);

    const submit = unitSpmiSchema.safeParse({ intent: 'submit', level: 'PS' });
    expect(submit.success).toBe(false);
    if (submit.success) return;
    const paths = submit.error.issues.map((issue) => issue.path.join('.'));
    expect(paths).toEqual(expect.arrayContaining(['nama', 'jumlahAuditor', 'certified', 'nonCertified', 'frekuensiPerTahun']));
  });

  it('requires Unit SPMI (Lainnya) only when Unit SPMI is "Lainnya", and only on submit', () => {
    expect(unitSpmiSchema.safeParse({ ...COMPLETE, level: 'Lainnya' }).success).toBe(false);
    expect(unitSpmiSchema.safeParse({ ...COMPLETE, level: 'Lainnya', levelCustom: 'Gugus Kendali Mutu Fakultas' }).success).toBe(true);
    expect(unitSpmiSchema.safeParse({ intent: 'draft', level: 'Lainnya' }).success).toBe(true);
  });

  it('turns a blank optional field into null', () => {
    const result = unitSpmiSchema.safeParse({ intent: 'draft', level: 'PT', nama: '', jumlahAuditor: '' });
    expect(result.success).toBe(true);
    if (result.success) expect(result.data).toMatchObject({ nama: null, jumlahAuditor: null });
  });

  it('coerces a numeric string count and rejects a negative one', () => {
    expect(unitSpmiSchema.safeParse({ ...COMPLETE, jumlahAuditor: '3' }).success).toBe(true);
    expect(unitSpmiSchema.safeParse({ ...COMPLETE, jumlahAuditor: -1 }).success).toBe(false);
  });

  it('defaults the three evidence slots and warningNotes, and has no single buktiFileIds', () => {
    const result = unitSpmiSchema.safeParse({ intent: 'draft', level: 'PT' });
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data).toMatchObject({ dokumenSpmiFileIds: [], buktiCertifiedFileIds: [], laporanAuditFileIds: [], warningNotes: {} });
      expect('buktiFileIds' in result.data).toBe(false);
    }
  });
});
