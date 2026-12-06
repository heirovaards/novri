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

describe('filterNavItems', () => {
  it('shows Periode, Pengguna, Referensi and Audit to admin_sistem (no LKPS data screens)', () => {
    expect(labelsFor('admin_sistem')).toEqual(['Periode', 'Pengguna', 'Referensi', 'Audit']);
  });

  it('shows every group to kaprodi except Pengguna', () => {
    expect(labelsFor('kaprodi')).toEqual([
      'Dashboard',
      'Identitas Pengusul',
      'Tim Penyusun',
      ...CRITERIA,
      'Verifikasi',
      ...MASTER,
      'Pustaka Bukti',
      'Pratinjau & Ekspor',
      'Periode',
      'Validasi',
      'Referensi',
      'Audit',
    ]);
  });

  it('shows admin_prodi the data screens but not Verifikasi or any Pengaturan item', () => {
    expect(labelsFor('admin_prodi')).toEqual(['Dashboard', 'Identitas Pengusul', 'Tim Penyusun', ...CRITERIA, ...MASTER, 'Pustaka Bukti', 'Pratinjau & Ekspor', 'Periode']);
  });

  // Phase 12 gives Criterion 3 its first DTPR-reachable page (3.A.2 Penelitian), joining
  // Criterion 1 (EWMP) in a DTPR's own nav; Phase 13 does the same for Criterion 4 (4.A.2 PkM) —
  // Criteria 2/5/6 stay `entries.manage_all`-only.
  it('shows Dashboard, 1. Budaya Mutu, 3. Relevansi Penelitian, 4. Relevansi PkM (their own entries) and Pustaka Bukti to dtpr', () => {
    expect(labelsFor('dtpr')).toEqual(['Dashboard', '1. Budaya Mutu', '3. Relevansi Penelitian', '4. Relevansi PkM', 'Pustaka Bukti']);
  });

  it('shows Dashboard and Pustaka Bukti to dosen', () => {
    expect(labelsFor('dosen')).toEqual(['Dashboard', 'Pustaka Bukti']);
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
