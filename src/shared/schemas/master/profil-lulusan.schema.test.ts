import { describe, expect, it } from 'vitest';
import { profilLulusanSchema } from './profil-lulusan.schema';

describe('profilLulusanSchema', () => {
  it('accepts a valid record', () => {
    expect(profilLulusanSchema.safeParse({ kode: 'PL 1', deskripsi: 'Deskripsi contoh' }).success).toBe(true);
  });

  it('rejects an empty kode', () => {
    expect(profilLulusanSchema.safeParse({ kode: '', deskripsi: 'Deskripsi contoh' }).success).toBe(false);
  });

  it('rejects an empty deskripsi', () => {
    expect(profilLulusanSchema.safeParse({ kode: 'PL 1', deskripsi: '' }).success).toBe(false);
  });

  it('accepts an optional id for updates', () => {
    expect(profilLulusanSchema.safeParse({ id: '11111111-1111-4111-8111-111111111111', kode: 'PL 1', deskripsi: 'Deskripsi contoh' }).success).toBe(true);
  });
});
