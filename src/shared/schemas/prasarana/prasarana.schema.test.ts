import { describe, expect, it } from 'vitest';
import { prasaranaSchema } from './prasarana.schema';

describe('prasaranaSchema', () => {
  it('accepts a draft with only the identifying field', () => {
    const result = prasaranaSchema.safeParse({ intent: 'draft', nama: 'Laboratorium Jaringan' });

    expect(result.success).toBe(true);
    if (!result.success) return;
    expect(result.data).toMatchObject({ nama: 'Laboratorium Jaringan', dayaTampung: null, kepemilikan: null, usePenelitian: false, usePkm: false, usePendidikan: false });
  });

  it('refuses a blank Nama Prasarana, even as a draft', () => {
    const result = prasaranaSchema.safeParse({ intent: 'draft', nama: '' });

    expect(result.success).toBe(false);
  });

  it('refuses submitting without the other required fields', () => {
    const result = prasaranaSchema.safeParse({ intent: 'submit', nama: 'Laboratorium Jaringan' });

    expect(result.success).toBe(false);
    if (result.success) return;
    const paths = result.error.issues.map((issue) => issue.path[0]);
    expect(paths).toEqual(expect.arrayContaining(['dayaTampung', 'luasM2', 'kepemilikan', 'lisensi', 'perangkat']));
  });

  it('refuses submitting with every usage left unticked', () => {
    const result = prasaranaSchema.safeParse({
      intent: 'submit',
      nama: 'Laboratorium Jaringan',
      dayaTampung: 20,
      luasM2: 36,
      kepemilikan: 'M',
      lisensi: 'L',
      perangkat: 'Komputer, switch, kabel LAN',
    });

    expect(result.success).toBe(false);
    if (result.success) return;
    expect(result.error.issues.some((issue) => issue.path[0] === 'usePenelitian')).toBe(true);
  });

  it('accepts submitting with every required field and at least one usage ticked', () => {
    const result = prasaranaSchema.safeParse({
      intent: 'submit',
      nama: 'Laboratorium Jaringan',
      dayaTampung: 20,
      luasM2: 36,
      kepemilikan: 'M',
      lisensi: 'L',
      perangkat: 'Komputer, switch, kabel LAN',
      usePenelitian: true,
    });

    expect(result.success).toBe(true);
  });

  it('treats a blank-string numeric input the same as absent', () => {
    const result = prasaranaSchema.safeParse({ intent: 'draft', nama: 'Laboratorium Jaringan', dayaTampung: '' });

    expect(result.success).toBe(true);
    if (!result.success) return;
    expect(result.data.dayaTampung).toBeNull();
  });
});
