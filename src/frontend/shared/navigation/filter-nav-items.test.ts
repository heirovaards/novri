import { describe, expect, it } from 'vitest';
import { filterNavItems } from './filter-nav-items';
import { navItems } from './nav-items';
import type { Role } from '@shared/permissions/capability.type';

function labelsFor(role: Role): string[] {
  return filterNavItems(navItems, { roles: [role] }).flatMap((group) => group.items.map((item) => item.label));
}

describe('filterNavItems', () => {
  it('shows Periode, Pengguna, Referensi and Audit to admin_sistem (no Dashboard, no Validasi, no Pustaka Bukti)', () => {
    expect(labelsFor('admin_sistem')).toEqual(['Periode', 'Pengguna', 'Referensi', 'Audit']);
  });

  it('shows Dashboard, Master Data, Pustaka Bukti, Periode, Validasi, Referensi and Audit to kaprodi (no Pengguna)', () => {
    expect(labelsFor('kaprodi')).toEqual([
      'Dashboard',
      'Dosen',
      'Mahasiswa',
      'Mitra',
      'Mata Kuliah',
      'Profil Lulusan',
      'CPL & CPMK',
      'Pustaka Bukti',
      'Periode',
      'Validasi',
      'Referensi',
      'Audit',
    ]);
  });

  it('shows Dashboard, Master Data, Pustaka Bukti and Periode to admin_prodi', () => {
    expect(labelsFor('admin_prodi')).toEqual(['Dashboard', 'Dosen', 'Mahasiswa', 'Mitra', 'Mata Kuliah', 'Profil Lulusan', 'CPL & CPMK', 'Pustaka Bukti', 'Periode']);
  });

  it('shows Dashboard and Pustaka Bukti to dtpr', () => {
    expect(labelsFor('dtpr')).toEqual(['Dashboard', 'Pustaka Bukti']);
  });

  it('shows Dashboard and Pustaka Bukti to dosen', () => {
    expect(labelsFor('dosen')).toEqual(['Dashboard', 'Pustaka Bukti']);
  });
});
