import { mkdir, mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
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
import { fileTable } from '../../../db/tables/file.table';
import { lkpsPeriodTable } from '../../../db/tables/lkps-period.table';
import { periodSnapshotTable } from '../../../db/tables/period-snapshot.table';
import { prodiTable } from '../../../db/tables/prodi.table';
import { deleteUnlinkedFileAction } from '../../evidence/actions/delete-unlinked-file.action';
import { listEvidenceFilesQuery } from '../../evidence/queries/list-evidence-files.query';
import { searchEvidenceOptionsQuery } from '../../evidence/queries/search-evidence-options.query';
import { listPeriodsQuery } from '../queries/list-periods.query';

const { getSessionUser } = vi.hoisted(() => ({ getSessionUser: vi.fn() }));
vi.mock('../../../auth/get-session-user', () => ({ getSessionUser }));

const { submitPeriodAction } = await import('./submit-period.action');
const { reopenPeriodAction } = await import('./reopen-period.action');

const db = getTestDb();

function makeUser(id: string, prodiId: string, roles: SessionUser['roles'], name = 'Test Actor'): SessionUser {
  return { id, name, email: `${id}@test.local`, roles, prodiId, dosenId: null, mustChangePassword: false };
}

describe('submitPeriodAction', () => {
  let prodiId: string;
  let tsYearId: string;
  let kaprodiId: string;
  let adminProdiId: string;
  let adminSistemId: string;
  let storageRoot: string;
  let previousStoragePath: string | undefined;

  beforeAll(async () => {
    previousStoragePath = process.env.STORAGE_LOCAL_PATH;
    storageRoot = await mkdtemp(path.join(tmpdir(), 'lkps-submit-period-'));
    process.env.STORAGE_LOCAL_PATH = storageRoot;

    await seedOrganisation(db);
    await seedAcademicYears(db);

    const [prodi] = await db.select({ id: prodiTable.id }).from(prodiTable).where(eq(prodiTable.kode, 'SI')).limit(1);
    prodiId = prodi!.id;
    const [year] = await db.select({ id: academicYearTable.id }).from(academicYearTable).where(eq(academicYearTable.startYear, 2025)).limit(1);
    tsYearId = year!.id;

    kaprodiId = await createTestUserRow({ name: 'Kaprodi Submit' });
    adminProdiId = await createTestUserRow({ name: 'Admin Prodi Submit' });
    adminSistemId = await createTestUserRow({ name: 'Admin Sistem Submit' });
  });

  beforeEach(async () => {
    await clearEntryTables();
    await db.delete(fileTable);
    await rm(storageRoot, { recursive: true, force: true });
    await mkdir(storageRoot, { recursive: true });
  });

  afterAll(async () => {
    await clearEntryTables();
    await db.delete(fileTable);
    await rm(storageRoot, { recursive: true, force: true });
    if (previousStoragePath === undefined) {
      delete process.env.STORAGE_LOCAL_PATH;
    } else {
      process.env.STORAGE_LOCAL_PATH = previousStoragePath;
    }
  });

  it('rejects non-Kaprodi actors with FORBIDDEN', async () => {
    const [period] = await db
      .insert(lkpsPeriodTable)
      .values({ prodiId, tsYearId, status: 'open', createdBy: kaprodiId })
      .returning();

    getSessionUser.mockResolvedValue(makeUser(adminProdiId, prodiId, ['admin_prodi']));
    const result = await submitPeriodAction({ periodId: period!.id, acknowledgeGaps: true });

    expect(result.ok).toBe(false);
    if (result.ok) throw new Error('expected failure');
    expect(result.code).toBe('FORBIDDEN');
  });

  it('rejects submission when gaps exist and acknowledgeGaps is false', async () => {
    const [period] = await db
      .insert(lkpsPeriodTable)
      .values({ prodiId, tsYearId, status: 'open', createdBy: kaprodiId })
      .returning();

    getSessionUser.mockResolvedValue(makeUser(kaprodiId, prodiId, ['kaprodi'], 'Kaprodi Submit'));
    const result = await submitPeriodAction({ periodId: period!.id, acknowledgeGaps: false });

    expect(result.ok).toBe(false);
    if (result.ok) throw new Error('expected failure');
    expect(result.code).toBe('VALIDATION_FAILED');

    // Period remains open and no snapshot was created.
    const [after] = await db.select().from(lkpsPeriodTable).where(eq(lkpsPeriodTable.id, period!.id)).limit(1);
    expect(after?.status).toBe('open');
    const snapshots = await db.select().from(periodSnapshotTable).where(eq(periodSnapshotTable.periodId, period!.id));
    expect(snapshots).toHaveLength(0);
  });

  it('locks the period, creates snapshot seq 1, logs period_lock, and keeps snapshot export out of /bukti', async () => {
    const [period] = await db
      .insert(lkpsPeriodTable)
      .values({ prodiId, tsYearId, status: 'open', createdBy: kaprodiId })
      .returning();

    getSessionUser.mockResolvedValue(makeUser(kaprodiId, prodiId, ['kaprodi'], 'Kaprodi Submit'));
    const result = await submitPeriodAction({ periodId: period!.id, acknowledgeGaps: true });

    expect(result.ok).toBe(true);
    if (!result.ok) throw new Error('expected ok');
    expect(result.data.seq).toBe(1);
    expect(result.data.periodId).toBe(period!.id);

    const [locked] = await db.select().from(lkpsPeriodTable).where(eq(lkpsPeriodTable.id, period!.id)).limit(1);
    expect(locked?.status).toBe('locked');
    expect(locked?.lockedBy).toBe(kaprodiId);
    expect(locked?.lockedAt).not.toBeNull();

    const [audit] = await db
      .select()
      .from(auditLogTable)
      .where(and(eq(auditLogTable.entityId, period!.id), eq(auditLogTable.action, 'period_lock')))
      .limit(1);
    expect(audit).toBeDefined();
    expect((audit?.meta as Record<string, unknown>)?.seq).toBe(1);

    // listPeriodsQuery returns lockedByName and snapshot history for PeriodManagementScreen.
    const periods = await listPeriodsQuery();
    expect(periods).toHaveLength(1);
    expect(periods[0]?.lockedByName).toBe('Kaprodi Submit');
    expect(periods[0]?.snapshots).toHaveLength(1);
    expect(periods[0]?.snapshots[0]).toMatchObject({
      seq: 1,
      createdByName: 'Kaprodi Submit',
      totalTables: 31,
      downloadHref: `/api/periode/${period!.id}/snapshot/1`,
    });

    // Snapshot export file must be invisible in /bukti and protected from deleteUnlinkedFileAction.
    const [snap] = await db.select().from(periodSnapshotTable).where(eq(periodSnapshotTable.id, result.data.snapshotId)).limit(1);
    expect(snap?.exportFileId).toBeTruthy();

    const evidenceFiles = await listEvidenceFilesQuery();
    expect(evidenceFiles.some((f) => f.id === snap!.exportFileId)).toBe(false);
    const pickerFiles = await searchEvidenceOptionsQuery('');
    expect(pickerFiles.some((f) => f.id === snap!.exportFileId)).toBe(false);
    const delResult = await deleteUnlinkedFileAction({ fileId: snap!.exportFileId });
    expect(delResult.ok).toBe(false);
    if (delResult.ok) throw new Error('expected failure');
    expect(delResult.code).toBe('IN_USE');
  });

  it('creates snapshot seq 2 when resubmitted after Admin Sistem reopens the period', async () => {
    const [period] = await db
      .insert(lkpsPeriodTable)
      .values({ prodiId, tsYearId, status: 'open', createdBy: kaprodiId })
      .returning();

    getSessionUser.mockResolvedValue(makeUser(kaprodiId, prodiId, ['kaprodi'], 'Kaprodi Submit'));
    const first = await submitPeriodAction({ periodId: period!.id, acknowledgeGaps: true });
    expect(first.ok).toBe(true);
    if (!first.ok) throw new Error('expected ok');
    expect(first.data.seq).toBe(1);

    // Second submit while locked is rejected with PERIOD_LOCKED.
    const whileLocked = await submitPeriodAction({ periodId: period!.id, acknowledgeGaps: true });
    expect(whileLocked.ok).toBe(false);
    if (whileLocked.ok) throw new Error('expected failure');
    expect(whileLocked.code).toBe('PERIOD_LOCKED');

    // Admin Sistem reopens with a reason >= 10 chars.
    getSessionUser.mockResolvedValue(makeUser(adminSistemId, prodiId, ['admin_sistem'], 'Admin Sistem Submit'));
    const reopened = await reopenPeriodAction({ periodId: period!.id, reason: 'Perlu koreksi data dosen sebelum pengumpulan final.' });
    expect(reopened.ok).toBe(true);

    // Kaprodi submits again -> seq 2, and seq 1 is preserved.
    getSessionUser.mockResolvedValue(makeUser(kaprodiId, prodiId, ['kaprodi'], 'Kaprodi Submit'));
    const second = await submitPeriodAction({ periodId: period!.id, acknowledgeGaps: true });
    expect(second.ok).toBe(true);
    if (!second.ok) throw new Error('expected ok');
    expect(second.data.seq).toBe(2);

    const periods = await listPeriodsQuery();
    expect(periods[0]?.reopenReason).toBe('Perlu koreksi data dosen sebelum pengumpulan final.');
    expect(periods[0]?.snapshots.map((s) => s.seq)).toEqual([2, 1]);
  });
});
