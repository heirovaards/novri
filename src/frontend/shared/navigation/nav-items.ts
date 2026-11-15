import { LayoutDashboard, UserCog, SlidersHorizontal, ListTree, History, CalendarRange } from 'lucide-react';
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
    label: 'LAPORAN',
    items: [{ label: 'Periode', href: appRoutes.periode, icon: CalendarRange, capabilities: ['period.view'] }],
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
