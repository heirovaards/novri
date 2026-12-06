import { describe, expect, it } from 'vitest';
import { visiMisiSchema } from './visi-misi.schema';

describe('visiMisiSchema', () => {
  it('accepts a draft with every field blank', () => {
    const result = visiMisiSchema.safeParse({ intent: 'draft' });

    expect(result.success).toBe(true);
    if (!result.success) return;
    expect(result.data).toMatchObject({ visiPt: null, visiUpps: null, visiKeilmuanPs: null, misiPt: null, misiUpps: null });
  });

  it('requires all five fields on submit', () => {
    const result = visiMisiSchema.safeParse({ intent: 'submit', visiPt: 'Visi PT' });

    expect(result.success).toBe(false);
    if (result.success) return;
    const fields = result.error.issues.map((issue) => issue.path[0]);
    expect(fields).toEqual(expect.arrayContaining(['visiUpps', 'visiKeilmuanPs', 'misiPt', 'misiUpps']));
  });

  it('accepts a fully filled submit', () => {
    const result = visiMisiSchema.safeParse({
      intent: 'submit',
      visiPt: 'Visi PT',
      visiUpps: 'Visi UPPS',
      visiKeilmuanPs: 'Visi Keilmuan PS',
      misiPt: 'Misi PT',
      misiUpps: 'Misi UPPS',
    });

    expect(result.success).toBe(true);
  });

  it('preserves line breaks', () => {
    const result = visiMisiSchema.safeParse({ intent: 'draft', visiPt: 'Baris 1\nBaris 2' });

    expect(result.success).toBe(true);
    if (!result.success) return;
    expect(result.data.visiPt).toBe('Baris 1\nBaris 2');
  });
});
