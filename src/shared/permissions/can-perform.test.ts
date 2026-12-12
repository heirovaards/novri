import { describe, expect, it } from 'vitest';
import { canPerform } from './can-perform';
import type { Capability, Role } from './capability.type';

const ALL_ROLES: Role[] = ['admin_sistem', 'kaprodi', 'admin_prodi', 'dtpr', 'dosen'];

// Independently transcribed from PRD §5 D-21 (three-tier flattening), not from
// permission-matrix.ts, so this test catches a transcription mistake rather than checking the
// matrix against itself.
const EXPECTED: Record<Capability, Role[]> = {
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

describe('canPerform', () => {
  for (const capability of Object.keys(EXPECTED) as Capability[]) {
    for (const role of ALL_ROLES) {
      const expected = EXPECTED[capability].includes(role);
      it(`${capability} × ${role} → ${expected}`, () => {
        expect(canPerform({ roles: [role] }, capability)).toBe(expected);
      });
    }
  }

  it('is the union across multiple roles', () => {
    expect(canPerform({ roles: ['dosen'] }, 'users.manage')).toBe(false);
    expect(canPerform({ roles: ['dosen', 'admin_sistem'] }, 'users.manage')).toBe(true);
  });
});
