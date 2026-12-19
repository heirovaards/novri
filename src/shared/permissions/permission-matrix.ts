import type { Capability, Role } from './capability.type';

/**
 * Three-tier permission matrix (PRD §5 D-21): all five account-role labels stay intact in the
 * schema and UI for potential future re-differentiation, while permissions flatten to:
 * - Universal (every role): full data entry, master data, import, Nihil, preview, export,
 *   full dashboard, full evidence library, and read-only period history.
 * - Kaprodi: additionally verification, period creation/submission, and validation settings.
 * - Admin Sistem: additionally users and period reopen.
 *
 * Reference lists and the audit log are held by both Admin Sistem and Kaprodi, unchanged by D-21:
 * "admin" there means user administration and period reopening, not everything under Pengaturan,
 * and the head of prodi keeps reference-list management and audit visibility.
 */
const ALL_ROLES: Role[] = ['admin_sistem', 'kaprodi', 'admin_prodi', 'dtpr', 'dosen'];

export const permissionMatrix: Record<Capability, Role[]> = {
  'users.manage': ['admin_sistem'],
  'refs.manage': ['admin_sistem', 'kaprodi'],
  'audit.view': ['admin_sistem', 'kaprodi'],
  'period.reopen': ['admin_sistem'],
  'period.create': ['kaprodi'],
  'period.submit': ['kaprodi'],
  'settings.validation': ['kaprodi'],
  'entries.verify': ['kaprodi'],
  'period.view': ALL_ROLES,
  'master.manage': ALL_ROLES,
  'import.run': ALL_ROLES,
  'entries.manage_all': ALL_ROLES,
  'table.nihil': ALL_ROLES,
  'preview.view': ALL_ROLES,
  'export.run': ALL_ROLES,
  'dashboard.full': ALL_ROLES,
  'evidence.view_all': ALL_ROLES,
};
