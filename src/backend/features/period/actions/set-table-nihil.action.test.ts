import { and, eq } from 'drizzle-orm';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type { SessionUser } from '@shared/types/session-user.type';
import { getTestDb } from '../../../../../tests/helpers/get-test-db';
import { clearEntryTables } from '../../../../../tests/helpers/clear-entry-tables';
import { createTestUserRow } from '../../../../../tests/helpers/create-test-user-row';
import { seedOrganisation } from '../../../db/seed/seed-organisation';
import { seedAcademicYears } from '../../../db/seed/seed-academic-years';
import { academicYearTable } from '../../../db/tables/academic-year.table';
import { auditLogTable } from '../../../db/tables/audit-log.table';
import { danaTable } from '../../../db/tables/dana.table';
import { lkpsPeriodTable } from '../../../db/tables/lkps-period.table';
import { periodTableFlagTable } from '../../../db/tables/period-table-flag.table';
import { prodiTable } from '../../../db/tables/prodi.table';

const { getSessionUser } = vi.hoisted(() => ({ getSessionUser: vi.fn() }));
vi.mock('../../../auth/get-session-user', () => ({ getSessionUser }));

const { setTableNihilAction } = await import('./set-table-nihil.action');

const db = getTestDb();
let prodiId: string;
let tsYearId: string;

function actor(id: string, roles: SessionUser['roles']): SessionUser {
  return { id, name: `User ${id}`, email: `${id}@test.local`, roles, prodiId: 'unused', dosenId: null, mustChangePassword: false };
}

async function openPeriod(status: 'open' | 'locked' = 'open'): Promise<string> {
  const [row] = await db
    .insert(lkpsPeriodTable)
    .values({ prodiId, tsYearId, status, createdBy: 'nihil-kaprodi', lockedAt: status === 'locked' ? new Date() : null })
    .returning({ id: lkpsPeriodTable.id });
  return row!.id;
}

beforeAll(async () => {
  await seedOrganisation(db);
  await seedAcademicYears(db);
  const [prodi] = await db.select({ id: prodiTable.id }).from(prodiTable).limit(1);
  prodiId = prodi!.id;
  const [tsYear] = await db.select().from(academicYearTable).where(eq(academicYearTable.startYear, 2025)).limit(1);
  tsYearId = tsYear!.id;
  await createTestUserRow({ id: 'nihil-kaprodi', email: 'nihil-kaprodi@test.local', name: 'Nihil Kaprodi' });
  await createTestUserRow({ id: 'nihil-dosen', email: 'nihil-dosen@test.local', name: 'Nihil Dosen' });
});

beforeEach(async () => {
  await db.delete(periodTableFlagTable);
  await db.delete(danaTable);
  await clearEntryTables();
  await db.delete(auditLogTable);
  getSessionUser.mockResolvedValue(actor('nihil-kaprodi', ['kaprodi']));
});

// `period_table_flag` rows outlive this file and would block the next one's `lkps_period`
// cleanup, so this file clears what it created.
afterAll(async () => {
  await db.delete(periodTableFlagTable);
  await db.delete(danaTable);
  await clearEntryTables();
});

describe('setTableNihilAction', () => {
  it('marks an entry-list table Nihil and logs nihil_set', async () => {
    const periodId = await openPeriod();

    const result = await setTableNihilAction({ tableCode: '1.A.3', isNihil: true, note: 'Belum ada penggunaan dana.' });

    expect(result.ok).toBe(true);
    const [flag] = await db.select().from(periodTableFlagTable).where(eq(periodTableFlagTable.periodId, periodId));
    expect(flag).toMatchObject({ tableCode: '1.A.3', isNihil: true, note: 'Belum ada penggunaan dana.', updatedBy: 'nihil-kaprodi' });

    const [log] = await db.select().from(auditLogTable).where(eq(auditLogTable.action, 'nihil_set'));
    expect(log).toMatchObject({ actorUserId: 'nihil-kaprodi', entityType: 'period_table_flag' });
  });

  it('accepts a table slug as well as its code', async () => {
    await openPeriod();

    expect((await setTableNihilAction({ tableCode: '1a3', isNihil: true })).ok).toBe(true);

    const [flag] = await db.select().from(periodTableFlagTable);
    expect(flag?.tableCode).toBe('1.A.3');
  });

  it('clears the flag and logs nihil_clear', async () => {
    await openPeriod();
    await setTableNihilAction({ tableCode: '1.A.3', isNihil: true, note: 'Belum ada.' });

    expect((await setTableNihilAction({ tableCode: '1.A.3', isNihil: false })).ok).toBe(true);

    const [flag] = await db.select().from(periodTableFlagTable);
    expect(flag).toMatchObject({ isNihil: false, note: null });
    expect(await db.select().from(auditLogTable).where(eq(auditLogTable.action, 'nihil_clear'))).toHaveLength(1);
  });

  it('refuses to mark a table Nihil while it still holds entries', async () => {
    await openPeriod();
    await db.insert(danaTable).values({ prodiId, kind: 'penggunaan', labelCustom: 'Belanja Operasional', status: 'draft' });

    const result = await setTableNihilAction({ tableCode: '1.A.3', isNihil: true });

    expect(result).toMatchObject({ ok: false, code: 'CONFLICT', message: 'Hapus atau pindahkan entri terlebih dahulu.' });
    expect(await db.select().from(periodTableFlagTable)).toHaveLength(0);
  });

  it('counts only the entries of that table, not the whole entity', async () => {
    await openPeriod();
    await db.insert(danaTable).values({ prodiId, kind: 'sumber', labelCustom: 'Hibah Yayasan', status: 'draft' });

    // 1.A.2 holds the row; 1.A.3 is empty and may still be marked Nihil.
    expect((await setTableNihilAction({ tableCode: '1.A.3', isNihil: true })).ok).toBe(true);
    expect(await setTableNihilAction({ tableCode: '1.A.2', isNihil: true })).toMatchObject({ ok: false, code: 'CONFLICT' });
  });

  it('refuses a table that is not an entry list', async () => {
    await openPeriod();

    // 2.A.1 is a year table: it has required records rather than "nothing to report".
    expect(await setTableNihilAction({ tableCode: '2.A.1', isNihil: true })).toMatchObject({ ok: false, code: 'INVALID_INPUT' });
  });

  it('allows dosen (PRD §5 D-21) and refuses a caller with no roles', async () => {
    await openPeriod();
    getSessionUser.mockResolvedValue(actor('nihil-dosen', []));
    expect(await setTableNihilAction({ tableCode: '1.A.3', isNihil: true })).toMatchObject({ ok: false, code: 'FORBIDDEN' });

    getSessionUser.mockResolvedValue(actor('nihil-dosen', ['dosen']));
    expect((await setTableNihilAction({ tableCode: '1.A.3', isNihil: true })).ok).toBe(true);
  });

  it('refuses while the period is locked, and when there is none', async () => {
    expect(await setTableNihilAction({ tableCode: '1.A.3', isNihil: true })).toMatchObject({ ok: false, code: 'NO_ACTIVE_PERIOD' });

    await openPeriod('locked');
    expect(await setTableNihilAction({ tableCode: '1.A.3', isNihil: true })).toMatchObject({ ok: false, code: 'PERIOD_LOCKED' });
  });

  it('rejects an unknown table code', async () => {
    await openPeriod();

    expect(await setTableNihilAction({ tableCode: '9.Z.9', isNihil: true })).toMatchObject({ ok: false, code: 'NOT_FOUND' });
  });

  it('keeps one flag row per table across repeated calls', async () => {
    const periodId = await openPeriod();
    await setTableNihilAction({ tableCode: '1.A.3', isNihil: true });
    await setTableNihilAction({ tableCode: '1.A.3', isNihil: false });
    await setTableNihilAction({ tableCode: '1.A.3', isNihil: true, note: 'Tetap nihil.' });

    const rows = await db
      .select()
      .from(periodTableFlagTable)
      .where(and(eq(periodTableFlagTable.periodId, periodId), eq(periodTableFlagTable.tableCode, '1.A.3')));
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ isNihil: true, note: 'Tetap nihil.' });
  });
});
