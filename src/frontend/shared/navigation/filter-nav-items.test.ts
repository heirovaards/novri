import { describe, expect, it } from 'vitest';
import { filterNavItems } from './filter-nav-items';
import { navItems } from './nav-items';
import type { Role } from '@shared/permissions/capability.type';

function labelsFor(role: Role): string[] {
  return filterNavItems(navItems, { roles: [role] }).flatMap((group) => group.items.map((item) => item.label));
}

describe('filterNavItems', () => {
  it('shows Periode, Pengguna, Referensi and Audit to admin_sistem (no Dashboard, no Validasi)', () => {
    expect(labelsFor('admin_sistem')).toEqual(['Periode', 'Pengguna', 'Referensi', 'Audit']);
  });

  it('shows Dashboard, Master Data, Periode, Validasi, Referensi and Audit to kaprodi (no Pengguna)', () => {
    expect(labelsFor('kaprodi')).toEqual([
      'Dashboard',
      'Dosen',
      'Mahasiswa',
      'Mitra',
      'Mata Kuliah',
      'Profil Lulusan',
      'CPL & CPMK',
      'Periode',
      'Validasi',
      'Referensi',
      'Audit',
    ]);
  });

  it('shows Dashboard, Master Data and Periode to admin_prodi', () => {
    expect(labelsFor('admin_prodi')).toEqual(['Dashboard', 'Dosen', 'Mahasiswa', 'Mitra', 'Mata Kuliah', 'Profil Lulusan', 'CPL & CPMK', 'Periode']);
  });

  it('shows only Dashboard to dtpr', () => {
    expect(labelsFor('dtpr')).toEqual(['Dashboard']);
  });

  it('shows only Dashboard to dosen', () => {
    expect(labelsFor('dosen')).toEqual(['Dashboard']);
  });
});
