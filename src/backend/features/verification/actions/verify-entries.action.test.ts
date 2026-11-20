import { randomUUID } from 'node:crypto';
import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type { SessionUser } from '@shared/types/session-user.type';
import { getTestDb } from '../../../../../tests/helpers/get-test-db';
import { clearEntryTables } from '../../../../../tests/helpers/clear-entry-tables';
import { createTestUserRow } from '../../../../../tests/helpers/create-test-user-row';
import { seedOrganisation } from '../../../db/seed/seed-organisation';
import { seedAcademicYears } from '../../../db/seed/seed-academic-years';
import { prodiTable } from '../../../db/tables/prodi.table';
import { academicYearTable } from '../../../db/tables/academic-year.table';
import { lkpsPeriodTable } from '../../../db/tables/lkps-period.table';
import { dosenTable } from '../../../db/tables/dosen.table';
import { ewmpTable } from '../../../db/tables/ewmp.table';
import { pimpinanUnitTable } from '../../../db/tables/pimpinan-unit.table';
import { auditLogTable } from '../../../db/tables/audit-log.table';

const { getSessionUser } = vi.hoisted(() => ({ getSessionUser: vi.fn() }));
vi.mock('../../../auth/get-session-user', () => ({ getSessionUser }));

const { verifyEntriesAction } = await import('./verify-entries.action');

const db = getTestDb();
let prodiId: string;
let tsYearId: string;
let periodId: string;
let dosenId: string;

function actor(id: string, roles: SessionUser['roles']): SessionUser {
  return { id, name: `User ${id}`, email: `${id}@test.local`, roles, prodiId: 'unused', dosenId: null, mustChangePassword: false };
}

async function insertPimpinan(unitKerja: string, values: Partial<typeof pimpinanUnitTable.$inferInsert> = {}): Promise<string> {
  const [row] = await db
    .insert(pimpinanUnitTable)
    .values({ prodiId, periodId, unitKerja, namaKetua: 'Ketua A', status: 'submitted', submittedAt: new Date(), submittedBy: 'adminprodi-v', ...values })
    .returning({ id: pimpinanUnitTable.id });
  return row!.id;
}

beforeAll(async () => {
  await seedOrganisation(db);
  await seedAcademicYears(db);
  const [prodi] = await db.select({ id: prodiTable.id }).from(prodiTable).limit(1);
  prodiId = prodi!.id;
  const years = await db.select({ id: academicYearTable.id }).from(academicYearTable).orderBy(academicYearTable.label).limit(5);
  tsYearId = years[4]!.id;
  await createTestUserRow({ id: 'kaprodi-v', email: 'kaprodi-v@test.local', name: 'Kaprodi V' });
  await createTestUserRow({ id: 'adminprodi-v', email: 'adminprodi-v@test.local', name: 'Admin Prodi V' });
});

beforeEach(async () => {
  await db.delete(auditLogTable);
  await db.delete(ewmpTable);
  await db.delete(pimpinanUnitTable);
  await db.delete(dosenTable);
  await clearEntryTables();

  const [period] = await db.insert(lkpsPeriodTable).values({ prodiId, tsYearId, status: 'open', createdBy: 'kaprodi-v' }).returning({ id: lkpsPeriodTable.id });
  periodId = period!.id;
  const [dosen] = await db.insert(dosenTable).values({ prodiId, nidn: '0401019020', nama: 'Dr. Vera' }).returning({ id: dosenTable.id });
  dosenId = dosen!.id;

  getSessionUser.mockResolvedValue(actor('kaprodi-v', ['kaprodi']));
});

// Clearing only in beforeEach leaves the last test's rows behind, and every later file that
// deletes lkps_period then dies on a live FK — in files this one never touched.
afterAll(async () => {
  await db.delete(auditLogTable);
  await db.delete(ewmpTable);
  await db.delete(pimpinanUnitTable);
  await db.delete(dosenTable);
  await clearEntryTables();
});

describe('verifyEntriesAction', () => {
  it('verifies one entry and stamps the verifier', async () => {
    const id = await insertPimpinan('UPPS');

    expect(await verifyEntriesAction({ entries: [{ entityType: 'pimpinan_unit', id, rowVersion: 1 }] })).toMatchObject({ ok: true, data: { verifiedCount: 1 } });

    const [row] = await db.select().from(pimpinanUnitTable).where(eq(pimpinanUnitTable.id, id));
    expect(row).toMatchObject({ status: 'verified', verifiedBy: 'kaprodi-v', selfVerified: false, rowVersion: 2 });
    expect(row?.verifiedAt).toBeInstanceOf(Date);
  });

  it('verifies many across entities in one go', async () => {
    const first = await insertPimpinan('UPPS');
    const second = await insertPimpinan('PS');
    const [ewmp] = await db
      .insert(ewmpTable)
      .values({ prodiId, dosenId, academicYearId: tsYearId, ownerDosenId: dosenId, status: 'submitted', submittedAt: new Date(), submittedBy: 'adminprodi-v' })
      .returning({ id: ewmpTable.id });

    const result = await verifyEntriesAction({
      entries: [
        { entityType: 'pimpinan_unit', id: first, rowVersion: 1 },
        { entityType: 'pimpinan_unit', id: second, rowVersion: 1 },
        { entityType: 'ewmp', id: ewmp!.id, rowVersion: 1 },
      ],
    });

    expect(result).toMatchObject({ ok: true, data: { verifiedCount: 3 } });
    const verified = await db.select().from(pimpinanUnitTable);
    expect(verified.every((row) => row.status === 'verified')).toBe(true);
  });

  it('changes nothing when one row has a stale rowVersion (FR-09.5)', async () => {
    const good = await insertPimpinan('UPPS');
    const stale = await insertPimpinan('PS');

    const result = await verifyEntriesAction({
      entries: [
        { entityType: 'pimpinan_unit', id: good, rowVersion: 1 },
        { entityType: 'pimpinan_unit', id: stale, rowVersion: 9 },
      ],
    });

    expect(result).toMatchObject({ ok: false, code: 'CONFLICT' });
    const rows = await db.select().from(pimpinanUnitTable);
    expect(rows.every((row) => row.status === 'submitted')).toBe(true);
    expect(rows.every((row) => row.rowVersion === 1)).toBe(true);
  });

  it('changes nothing when one row is no longer submitted', async () => {
    const good = await insertPimpinan('UPPS');
    const alreadyVerified = await insertPimpinan('PS', { status: 'verified' });

    const result = await verifyEntriesAction({
      entries: [
        { entityType: 'pimpinan_unit', id: good, rowVersion: 1 },
        { entityType: 'pimpinan_unit', id: alreadyVerified, rowVersion: 1 },
      ],
    });

    expect(result).toMatchObject({ ok: false, code: 'CONFLICT' });
    const [untouched] = await db.select().from(pimpinanUnitTable).where(eq(pimpinanUnitTable.id, good));
    expect(untouched?.status).toBe('submitted');
  });

  it('writes no audit row when the batch is rolled back', async () => {
    const good = await insertPimpinan('UPPS');
    const stale = await insertPimpinan('PS');

    await verifyEntriesAction({
      entries: [
        { entityType: 'pimpinan_unit', id: good, rowVersion: 1 },
        { entityType: 'pimpinan_unit', id: stale, rowVersion: 9 },
      ],
    });

    const verifyRows = await db.select().from(auditLogTable).where(eq(auditLogTable.action, 'verify'));
    expect(verifyRows).toHaveLength(0);
  });

  it('logs one verify event per entry', async () => {
    const first = await insertPimpinan('UPPS');
    const second = await insertPimpinan('PS');

    await verifyEntriesAction({
      entries: [
        { entityType: 'pimpinan_unit', id: first, rowVersion: 1 },
        { entityType: 'pimpinan_unit', id: second, rowVersion: 1 },
      ],
    });

    const verifyRows = await db.select().from(auditLogTable).where(eq(auditLogTable.action, 'verify'));
    expect(verifyRows).toHaveLength(2);
    expect(verifyRows.every((row) => row.actorUserId === 'kaprodi-v')).toBe(true);
  });

  it('refuses anyone but Kaprodi', async () => {
    const id = await insertPimpinan('UPPS');
    getSessionUser.mockResolvedValue(actor('adminprodi-v', ['admin_prodi']));

    expect(await verifyEntriesAction({ entries: [{ entityType: 'pimpinan_unit', id, rowVersion: 1 }] })).toMatchObject({ ok: false, code: 'FORBIDDEN' });
  });

  it('refuses an empty selection and an unknown entry', async () => {
    expect((await verifyEntriesAction({ entries: [] })).ok).toBe(false);
    expect(await verifyEntriesAction({ entries: [{ entityType: 'pimpinan_unit', id: randomUUID(), rowVersion: 1 }] })).toMatchObject({ ok: false, code: 'NOT_FOUND' });
  });

  it('refuses a locked period and a missing one', async () => {
    const id = await insertPimpinan('UPPS');

    await db.update(lkpsPeriodTable).set({ status: 'locked', lockedAt: new Date() }).where(eq(lkpsPeriodTable.id, periodId));
    expect(await verifyEntriesAction({ entries: [{ entityType: 'pimpinan_unit', id, rowVersion: 1 }] })).toMatchObject({ ok: false, code: 'PERIOD_LOCKED' });

    await db.delete(pimpinanUnitTable);
    await clearEntryTables();
    expect(await verifyEntriesAction({ entries: [{ entityType: 'pimpinan_unit', id, rowVersion: 1 }] })).toMatchObject({ ok: false, code: 'NO_ACTIVE_PERIOD' });
  });
});
