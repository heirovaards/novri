import { and, eq } from 'drizzle-orm';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type { SessionUser } from '@shared/types/session-user.type';
import { clearEntryTables } from '../../../../../tests/helpers/clear-entry-tables';
import { createTestUserRow } from '../../../../../tests/helpers/create-test-user-row';
import { getTestDb } from '../../../../../tests/helpers/get-test-db';
import { seedAcademicYears } from '../../../db/seed/seed-academic-years';
import { seedOrganisation } from '../../../db/seed/seed-organisation';
import { academicYearTable } from '../../../db/tables/academic-year.table';
import { auditLogTable } from '../../../db/tables/audit-log.table';
import { lkpsPeriodTable } from '../../../db/tables/lkps-period.table';
import { periodSnapshotTable } from '../../../db/tables/period-snapshot.table';
import { prodiTable } from '../../../db/tables/prodi.table';

const { getSessionUser } = vi.hoisted(() => ({ getSessionUser: vi.fn() }));
vi.mock('../../../auth/get-session-user', () => ({ getSessionUser }));

const { reopenPeriodAction } = await import('./reopen-period.action');

const db = getTestDb();

function makeUser(id: string, prodiId: string, roles: SessionUser['roles'], name = 'Test Actor'): SessionUser {
  return { id, name, email: `${id}@test.local`, roles, prodiId, dosenId: null, mustChangePassword: false };
}

describe('reopenPeriodAction', () => {
  let prodiId: string;
  let year2025Id: string;
  let year2026Id: string;
  let adminSistemId: string;
  let kaprodiId: string;

  beforeAll(async () => {
    await seedOrganisation(db);
    await seedAcademicYears(db);

    const [prodi] = await db.select({ id: prodiTable.id }).from(prodiTable).where(eq(prodiTable.kode, 'SI')).limit(1);
    prodiId = prodi!.id;
    const [y25] = await db.select({ id: academicYearTable.id }).from(academicYearTable).where(eq(academicYearTable.startYear, 2025)).limit(1);
    const [y26] = await db.select({ id: academicYearTable.id }).from(academicYearTable).where(eq(academicYearTable.startYear, 2026)).limit(1);
    year2025Id = y25!.id;
    year2026Id = y26!.id;

    adminSistemId = await createTestUserRow({ name: 'Admin Sistem Reopen' });
    kaprodiId = await createTestUserRow({ name: 'Kaprodi Reopen' });
  });

  beforeEach(async () => {
    await clearEntryTables();
  });

  afterAll(async () => {
    await clearEntryTables();
  });

  it('requires period.reopen capability (rejects Kaprodi with FORBIDDEN)', async () => {
    const [period] = await db
      .insert(lkpsPeriodTable)
      .values({ prodiId, tsYearId: year2025Id, status: 'locked', createdBy: kaprodiId, lockedBy: kaprodiId, lockedAt: new Date() })
      .returning();

    getSessionUser.mockResolvedValue(makeUser(kaprodiId, prodiId, ['kaprodi']));
    const result = await reopenPeriodAction({ periodId: period!.id, reason: 'Perlu revisi data tabel sebelum finalisasi.' });

    expect(result.ok).toBe(false);
    if (result.ok) throw new Error('expected failure');
    expect(result.code).toBe('FORBIDDEN');
  });

  it('rejects a reason shorter than 10 characters with INVALID_INPUT', async () => {
    const [period] = await db
      .insert(lkpsPeriodTable)
      .values({ prodiId, tsYearId: year2025Id, status: 'locked', createdBy: kaprodiId, lockedBy: kaprodiId, lockedAt: new Date() })
      .returning();

    getSessionUser.mockResolvedValue(makeUser(adminSistemId, prodiId, ['admin_sistem']));
    const result = await reopenPeriodAction({ periodId: period!.id, reason: 'terlalu' });

    expect(result.ok).toBe(false);
    if (result.ok) throw new Error('expected failure');
    expect(result.code).toBe('INVALID_INPUT');
  });

  it('reopens a locked period, keeps snapshots intact, and logs period_reopen with reason', async () => {
    const [period] = await db
      .insert(lkpsPeriodTable)
      .values({ prodiId, tsYearId: year2025Id, status: 'locked', createdBy: kaprodiId, lockedBy: kaprodiId, lockedAt: new Date() })
      .returning();

    const [snapshot] = await db
      .insert(periodSnapshotTable)
      .values({
        periodId: period!.id,
        seq: 1,
        compiled: { version: 1 },
        createdBy: kaprodiId,
      })
      .returning();

    getSessionUser.mockResolvedValue(makeUser(adminSistemId, prodiId, ['admin_sistem'], 'Admin Sistem Reopen'));
    const reason = 'Perlu pembaruan bukti SK akreditasi dari fakultas.';
    const result = await reopenPeriodAction({ periodId: period!.id, reason });

    expect(result.ok).toBe(true);
    if (!result.ok) throw new Error('expected ok');
    expect(result.data.periodId).toBe(period!.id);

    const [reopened] = await db.select().from(lkpsPeriodTable).where(eq(lkpsPeriodTable.id, period!.id)).limit(1);
    expect(reopened?.status).toBe('open');
    expect(reopened?.reopenedBy).toBe(adminSistemId);
    expect(reopened?.reopenedAt).not.toBeNull();
    expect(reopened?.reopenReason).toBe(reason);

    // Earlier snapshot is strictly preserved.
    const snapshots = await db.select().from(periodSnapshotTable).where(eq(periodSnapshotTable.periodId, period!.id));
    expect(snapshots).toHaveLength(1);
    expect(snapshots[0]?.id).toBe(snapshot!.id);

    const [audit] = await db
      .select()
      .from(auditLogTable)
      .where(and(eq(auditLogTable.entityId, period!.id), eq(auditLogTable.action, 'period_reopen')))
      .limit(1);
    expect(audit).toBeDefined();
    expect((audit?.meta as Record<string, unknown>)?.reason).toBe(reason);
  });

  it('rejects with CONFLICT if another period is already open', async () => {
    const [lockedPeriod] = await db
      .insert(lkpsPeriodTable)
      .values({ prodiId, tsYearId: year2025Id, status: 'locked', createdBy: kaprodiId, lockedBy: kaprodiId, lockedAt: new Date() })
      .returning();
    await db
      .insert(lkpsPeriodTable)
      .values({ prodiId, tsYearId: year2026Id, status: 'open', createdBy: kaprodiId });

    getSessionUser.mockResolvedValue(makeUser(adminSistemId, prodiId, ['admin_sistem']));
    const result = await reopenPeriodAction({
      periodId: lockedPeriod!.id,
      reason: 'Ingin membuka periode lama sementara periode baru masih aktif.',
    });

    expect(result.ok).toBe(false);
    if (result.ok) throw new Error('expected failure');
    expect(result.code).toBe('CONFLICT');
  });

  it('rejects with CONFLICT if the target period is already open', async () => {
    const [openPeriod] = await db
      .insert(lkpsPeriodTable)
      .values({ prodiId, tsYearId: year2025Id, status: 'open', createdBy: kaprodiId })
      .returning();

    getSessionUser.mockResolvedValue(makeUser(adminSistemId, prodiId, ['admin_sistem']));
    const result = await reopenPeriodAction({
      periodId: openPeriod!.id,
      reason: 'Periode ini sebenarnya sudah terbuka.',
    });

    expect(result.ok).toBe(false);
    if (result.ok) throw new Error('expected failure');
    expect(result.code).toBe('CONFLICT');
  });
});
