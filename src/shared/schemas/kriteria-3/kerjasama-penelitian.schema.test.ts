import { describe, expect, it } from 'vitest';
import { kerjasamaPenelitianSchema } from './kerjasama-penelitian.schema';

const MITRA_ID = '11111111-1111-4111-8111-111111111111';
const DOSEN_ID = '22222222-2222-4222-8222-222222222222';
const TS2_ID = '33333333-3333-4333-8333-333333333333';
const TS1_ID = '44444444-4444-4444-8444-444444444444';

describe('kerjasamaPenelitianSchema', () => {
  it('accepts a draft with only Judul and Mitra, everything else left out', () => {
    const result = kerjasamaPenelitianSchema.safeParse({ intent: 'draft', judul: 'Kerjasama Riset Bersama', mitraId: MITRA_ID });

    expect(result.success).toBe(true);
    if (!result.success) return;
    expect(result.data).toMatchObject({ dosenId: null, sumberLingkup: null, durasiTahun: null, pendanaan: {} });
  });

  it('refuses a draft with no Judul', () => {
    const result = kerjasamaPenelitianSchema.safeParse({ intent: 'draft', mitraId: MITRA_ID });

    expect(result.success).toBe(false);
    if (result.success) return;
    expect(result.error.issues.some((issue) => issue.path[0] === 'judul')).toBe(true);
  });

  it('refuses a draft with no Mitra', () => {
    const result = kerjasamaPenelitianSchema.safeParse({ intent: 'draft', judul: 'Kerjasama Riset Bersama' });

    expect(result.success).toBe(false);
    if (result.success) return;
    expect(result.error.issues.some((issue) => issue.path[0] === 'mitraId')).toBe(true);
  });

  it('allows dosenId to stay blank on a draft (a Prodi-owned row in the making)', () => {
    const result = kerjasamaPenelitianSchema.safeParse({ intent: 'draft', judul: 'Kerjasama Riset Bersama', mitraId: MITRA_ID, dosenId: '' });

    expect(result.success).toBe(true);
    if (!result.success) return;
    expect(result.data.dosenId).toBeNull();
  });

  it('accepts dosenId fixed to a DTPR', () => {
    const result = kerjasamaPenelitianSchema.safeParse({ intent: 'draft', judul: 'Kerjasama Riset Bersama', mitraId: MITRA_ID, dosenId: DOSEN_ID });

    expect(result.success).toBe(true);
    if (!result.success) return;
    expect(result.data.dosenId).toBe(DOSEN_ID);
  });

  it('requires Sumber and Durasi only on submit', () => {
    const draft = kerjasamaPenelitianSchema.safeParse({ intent: 'draft', judul: 'Kerjasama Riset Bersama', mitraId: MITRA_ID });
    expect(draft.success).toBe(true);

    const submit = kerjasamaPenelitianSchema.safeParse({ intent: 'submit', judul: 'Kerjasama Riset Bersama', mitraId: MITRA_ID, pendanaan: { [TS2_ID]: 1000 } });
    expect(submit.success).toBe(false);
    if (submit.success) return;
    const fields = submit.error.issues.map((issue) => issue.path[0]);
    expect(fields).toContain('sumberLingkup');
    expect(fields).toContain('durasiTahun');
  });

  it('requires durasiTahun to be at least 1 whenever it is given', () => {
    const result = kerjasamaPenelitianSchema.safeParse({ intent: 'draft', judul: 'Kerjasama Riset Bersama', mitraId: MITRA_ID, durasiTahun: 0 });

    expect(result.success).toBe(false);
  });

  it('allows a blank year to stay blank on submit, as long as another year carries an amount', () => {
    const result = kerjasamaPenelitianSchema.safeParse({
      intent: 'submit',
      judul: 'Kerjasama Riset Bersama',
      mitraId: MITRA_ID,
      sumberLingkup: 'N',
      durasiTahun: 2,
      pendanaan: { [TS2_ID]: 50_000_000, [TS1_ID]: null },
    });

    expect(result.success).toBe(true);
  });

  it('refuses a submit with no year funded at all', () => {
    const result = kerjasamaPenelitianSchema.safeParse({
      intent: 'submit',
      judul: 'Kerjasama Riset Bersama',
      mitraId: MITRA_ID,
      sumberLingkup: 'N',
      durasiTahun: 2,
      pendanaan: { [TS2_ID]: null },
    });

    expect(result.success).toBe(false);
    if (result.success) return;
    expect(result.error.issues.some((issue) => issue.path[0] === 'pendanaan')).toBe(true);
  });

  it('does not require any year funded on a draft', () => {
    const result = kerjasamaPenelitianSchema.safeParse({ intent: 'draft', judul: 'Kerjasama Riset Bersama', mitraId: MITRA_ID, pendanaan: {} });

    expect(result.success).toBe(true);
  });
});
