import { LayoutDashboard, UserCog, SlidersHorizontal, ListTree, History, CalendarRange, UserSquare2, Users, Handshake, BookOpen, GraduationCap, Target, Library } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import type { Capability } from '@shared/permissions/capability.type';
import { appRoutes } from '@shared/constants/app-routes';

export type NavItem = {
  label: string;
  href: string;
  icon: LucideIcon;
  capabilities: Capability[];
};

export type NavGroup = {
  label: string;
  items: NavItem[];
};

export const navItems: NavGroup[] = [
  {
    label: 'UMUM',
    items: [{ label: 'Dashboard', href: appRoutes.dashboard, icon: LayoutDashboard, capabilities: ['dashboard.full', 'dashboard.my_tasks'] }],
  },
  {
    label: 'MASTER DATA',
    items: [
      { label: 'Dosen', href: appRoutes.masterDosen, icon: UserSquare2, capabilities: ['master.manage'] },
      { label: 'Mahasiswa', href: appRoutes.masterMahasiswa, icon: Users, capabilities: ['master.manage'] },
      { label: 'Mitra', href: appRoutes.masterMitra, icon: Handshake, capabilities: ['master.manage'] },
      { label: 'Mata Kuliah', href: appRoutes.masterMataKuliah, icon: BookOpen, capabilities: ['master.manage'] },
      { label: 'Profil Lulusan', href: appRoutes.masterProfilLulusan, icon: GraduationCap, capabilities: ['master.manage'] },
      { label: 'CPL & CPMK', href: appRoutes.masterCplCpmk, icon: Target, capabilities: ['master.manage'] },
    ],
  },
  {
    label: 'LAPORAN',
    items: [
      { label: 'Pustaka Bukti', href: appRoutes.bukti, icon: Library, capabilities: ['evidence.view_all', 'evidence.view_own'] },
      { label: 'Periode', href: appRoutes.periode, icon: CalendarRange, capabilities: ['period.view'] },
    ],
  },
  {
    label: 'PENGATURAN',
    items: [
      { label: 'Validasi', href: appRoutes.pengaturanValidasi, icon: SlidersHorizontal, capabilities: ['settings.validation'] },
      { label: 'Pengguna', href: appRoutes.adminPengguna, icon: UserCog, capabilities: ['users.manage'] },
      { label: 'Referensi', href: appRoutes.adminReferensi, icon: ListTree, capabilities: ['refs.manage'] },
      { label: 'Audit', href: appRoutes.adminAudit, icon: History, capabilities: ['audit.view'] },
    ],
  },
];
