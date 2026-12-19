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
  FileUp,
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
    items: [{ label: 'Dashboard', href: appRoutes.dashboard, icon: LayoutDashboard, capabilities: ['dashboard.full'] }],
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
      // Each criterion link opens its primary work screen; `CriterionTabs` on every page carries
      // users to the rest of the criterion's tables and its preview (FR-08 AC1).
      { label: '1. Budaya Mutu', href: '/kriteria-1/ewmp', icon: ShieldCheck, capabilities: ['entries.manage_all'] },
      { label: '2. Relevansi Pendidikan', href: '/kriteria-2/data-mahasiswa', icon: GraduationCap, capabilities: ['entries.manage_all'] },
      { label: '3. Relevansi Penelitian', href: '/kriteria-3/penelitian', icon: Microscope, capabilities: ['entries.manage_all'] },
      { label: '4. Relevansi PkM', href: '/kriteria-4/pkm', icon: HeartHandshake, capabilities: ['entries.manage_all'] },
      { label: '5. Akuntabilitas', href: '/kriteria-5/tata-kelola', icon: BarChart3, capabilities: ['entries.manage_all'] },
      { label: '6. Diferensiasi Misi', href: '/kriteria-6/visi-misi', icon: Compass, capabilities: ['entries.manage_all'] },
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
      { label: 'Pustaka Bukti', href: appRoutes.bukti, icon: Library, capabilities: ['evidence.view_all'] },
      { label: 'Pratinjau & Ekspor', href: appRoutes.ekspor, icon: FileDown, capabilities: ['export.run'] },
      { label: 'Impor & Templat', href: appRoutes.impor, icon: FileUp, capabilities: ['import.run'] },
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
