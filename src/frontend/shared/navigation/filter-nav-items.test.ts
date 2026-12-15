import { describe, expect, it } from 'vitest';
import { plannedPages } from '@shared/constants/planned-pages';
import { filterNavItems } from './filter-nav-items';
import { navItems } from './nav-items';
import type { Role } from '@shared/permissions/capability.type';

function labelsFor(role: Role): string[] {
  return filterNavItems(navItems, { roles: [role] }).flatMap((group) => group.items.map((item) => item.label));
}

const CRITERIA = ['1. Budaya Mutu', '2. Relevansi Pendidikan', '3. Relevansi Penelitian', '4. Relevansi PkM', '5. Akuntabilitas', '6. Diferensiasi Misi'];
const MASTER = ['Dosen', 'Mahasiswa', 'Mitra', 'Mata Kuliah', 'Profil Lulusan', 'CPL & CPMK'];
const UNIVERSAL = ['Dashboard', 'Identitas Pengusul', 'Tim Penyusun', ...CRITERIA, ...MASTER, 'Pustaka Bukti', 'Pratinjau & Ekspor', 'Impor & Templat', 'Periode'];

describe('filterNavItems', () => {
  it('shows all universal screens plus Pengguna, Referensi and Audit to admin_sistem (no Verifikasi or Validasi)', () => {
    expect(labelsFor('admin_sistem')).toEqual([...UNIVERSAL, 'Pengguna', 'Referensi', 'Audit']);
  });

  it('shows all universal screens plus Verifikasi, Validasi, Referensi and Audit to kaprodi (no Pengguna)', () => {
    expect(labelsFor('kaprodi')).toEqual([
      'Dashboard',
      'Identitas Pengusul',
      'Tim Penyusun',
      ...CRITERIA,
      'Verifikasi',
      ...MASTER,
      'Pustaka Bukti',
      'Pratinjau & Ekspor',
      'Impor & Templat',
      'Periode',
      'Validasi',
      'Referensi',
      'Audit',
    ]);
  });

  it.each(['admin_prodi', 'dtpr', 'dosen'] as const)('shows the universal input/report/master screens to %s (no Verifikasi or Pengaturan)', (role) => {
    expect(labelsFor(role)).toEqual(UNIVERSAL);
  });
});

describe('nav items marked "soon"', () => {
  const allItems = navItems.flatMap((group) => group.items);

  it('every "soon" item has a planned-pages entry, so the badge and the page agree', () => {
    const missing = allItems.filter((item) => item.soon && !plannedPages[item.href]).map((item) => item.href);
    expect(missing).toEqual([]);
  });

  it('no built item is marked "soon"', () => {
    const wrong = allItems.filter((item) => !item.soon && plannedPages[item.href]).map((item) => item.href);
    expect(wrong).toEqual([]);
  });
});
