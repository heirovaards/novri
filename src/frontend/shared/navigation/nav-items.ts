import {
  LayoutDashboard,
  UserCog,
  SlidersHorizontal,
  ListTree,
  History,
  CalendarRange,
  UserSquare2,
  Users,
  Handshake,
  BookOpen,
  GraduationCap,
  Target,
  Library,
  IdCard,
  ClipboardList,
  ShieldCheck,
  Microscope,
  HeartHandshake,
  BarChart3,
  Compass,
  CheckSquare,
  FileDown,
} from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import type { Capability } from '@shared/permissions/capability.type';
import { appRoutes } from '@shared/constants/app-routes';

export type NavItem = {
  label: string;
  href: string;
  icon: LucideIcon;
  capabilities: Capability[];
  /** Planned in TRD §5 but not built yet: the sidebar marks it and the catch-all route explains it. */
  soon?: boolean;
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
    label: 'IDENTITAS',
    items: [
      { label: 'Identitas Pengusul', href: appRoutes.identitasPengusul, icon: IdCard, capabilities: ['entries.manage_all'] },
      { label: 'Tim Penyusun', href: appRoutes.identitasTimPenyusun, icon: ClipboardList, capabilities: ['entries.manage_all'] },
    ],
  },
  {
    label: 'DATA KINERJA',
    items: [
      // href lands on 1.A.4 (EWMP), not Gambar 1.A: it is the one page of this criterion a DTPR
      // (entries.manage_own only, no entries.manage_all) can load without being redirected, and
      // `CriterionTabs` on every page carries anyone else straight to the other six (FR-08 AC1:
      // every table reachable from the sidebar). Phase 12's own acceptance checklist ("DTPR
      // navigation shows only their pages") is where a general per-role landing mechanism belongs,
      // once most of that criterion's pages are DTPR-only rather than one of seven.
      { label: '1. Budaya Mutu', href: '/kriteria-1/ewmp', icon: ShieldCheck, capabilities: ['entries.manage_all', 'entries.manage_own'] },
      { label: '2. Relevansi Pendidikan', href: '/kriteria-2/data-mahasiswa', icon: GraduationCap, capabilities: ['entries.manage_all'] },
      // href lands on 3.A.2 (Penelitian), not 3.A.1: the same DTPR-reachable-landing-page
      // reasoning as Criterion 1's own comment above — 3.A.1 is entries.manage_all-only.
      { label: '3. Relevansi Penelitian', href: '/kriteria-3/penelitian', icon: Microscope, capabilities: ['entries.manage_all', 'entries.manage_own'] },
      // href lands on 4.A.2 (PkM), not 4.A.1: the same DTPR-reachable-landing-page reasoning as
      // Criterion 1 and 3's own comments above — 4.A.1 is entries.manage_all-only.
      { label: '4. Relevansi PkM', href: '/kriteria-4/pkm', icon: HeartHandshake, capabilities: ['entries.manage_all', 'entries.manage_own'] },
      { label: '5. Akuntabilitas', href: '/kriteria-5/tata-kelola', icon: BarChart3, capabilities: ['entries.manage_all'], soon: true },
      { label: '6. Diferensiasi Misi', href: '/kriteria-6/visi-misi', icon: Compass, capabilities: ['entries.manage_all'], soon: true },
    ],
  },
  {
    label: 'VERIFIKASI',
    items: [{ label: 'Verifikasi', href: appRoutes.verifikasi, icon: CheckSquare, capabilities: ['entries.verify'] }],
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
      { label: 'Pratinjau & Ekspor', href: '/ekspor', icon: FileDown, capabilities: ['export.run'], soon: true },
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
