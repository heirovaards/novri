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

const { submitEntryAction } = await import('./submit-entry.action');

const db = getTestDb();
let prodiId: string;
let tsYearId: string;
let periodId: string;
let ownDosenId: string;
let otherDosenId: string;

function actor(id: string, roles: SessionUser['roles'], dosenId: string | null = null): SessionUser {
  return { id, name: `User ${id}`, email: `${id}@test.local`, roles, prodiId: 'unused', dosenId, mustChangePassword: false };
}

/** Every SKS column filled, so V-01 passes and the entry is submittable. */
const completeSks = {
  sksPsSendiri: '6.00',
  sksPsLainPtSendiri: '2.00',
  sksPtLain: '0.00',
  sksPenelitian: '3.00',
  sksPkm: '2.00',
  sksManPtSendiri: '1.00',
  sksManPtLain: '0.00',
};

async function insertEwmp(dosenId: string, values: Partial<typeof ewmpTable.$inferInsert> = {}): Promise<string> {
  const [row] = await db
    .insert(ewmpTable)
    .values({ prodiId, dosenId, academicYearId: tsYearId, ownerDosenId: dosenId, status: 'draft', ...completeSks, ...values })
    .returning({ id: ewmpTable.id });
  return row!.id;
}

beforeAll(async () => {
  await seedOrganisation(db);
  await seedAcademicYears(db);
  const [prodi] = await db.select({ id: prodiTable.id }).from(prodiTable).limit(1);
  prodiId = prodi!.id;
  const years = await db.select({ id: academicYearTable.id }).from(academicYearTable).orderBy(academicYearTable.label).limit(5);
  tsYearId = years[4]!.id;
  await createTestUserRow({ id: 'kaprodi-s', email: 'kaprodi-s@test.local', name: 'Kaprodi S' });
  await createTestUserRow({ id: 'adminprodi-s', email: 'adminprodi-s@test.local', name: 'Admin Prodi S' });
  await createTestUserRow({ id: 'dtpr-s', email: 'dtpr-s@test.local', name: 'DTPR S' });
  await createTestUserRow({ id: 'dosen-s', email: 'dosen-s@test.local', name: 'Dosen S' });
});

beforeEach(async () => {
  await db.delete(auditLogTable);
  await db.delete(ewmpTable);
  await db.delete(pimpinanUnitTable);
  await db.delete(dosenTable);
  await clearEntryTables();

  const [period] = await db.insert(lkpsPeriodTable).values({ prodiId, tsYearId, status: 'open', createdBy: 'kaprodi-s' }).returning({ id: lkpsPeriodTable.id });
  periodId = period!.id;
  const [own] = await db.insert(dosenTable).values({ prodiId, nidn: '0401019010', nama: 'Dr. Own' }).returning({ id: dosenTable.id });
  const [other] = await db.insert(dosenTable).values({ prodiId, nidn: '0401019011', nama: 'Dr. Other' }).returning({ id: dosenTable.id });
  ownDosenId = own!.id;
  otherDosenId = other!.id;

  getSessionUser.mockResolvedValue(actor('adminprodi-s', ['admin_prodi']));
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

describe('submitEntryAction', () => {
  it('moves a draft to submitted and stamps who submitted it', async () => {
    const id = await insertEwmp(ownDosenId);

    const result = await submitEntryAction({ entityType: 'ewmp', id, rowVersion: 1 });

    expect(result).toMatchObject({ ok: true, data: { id, status: 'submitted', rowVersion: 2 } });
    const [row] = await db.select().from(ewmpTable).where(eq(ewmpTable.id, id));
    expect(row).toMatchObject({ status: 'submitted', submittedBy: 'adminprodi-s', selfVerified: false, rowVersion: 2 });
    expect(row?.submittedAt).toBeInstanceOf(Date);
  });

  it('lands a Kaprodi submit on verified with self_verified (D-12)', async () => {
    const id = await insertEwmp(ownDosenId);
    getSessionUser.mockResolvedValue(actor('kaprodi-s', ['kaprodi']));

    const result = await submitEntryAction({ entityType: 'ewmp', id, rowVersion: 1 });

    expect(result).toMatchObject({ ok: true, data: { status: 'verified' } });
    const [row] = await db.select().from(ewmpTable).where(eq(ewmpTable.id, id));
    expect(row).toMatchObject({ status: 'verified', selfVerified: true, verifiedBy: 'kaprodi-s' });
  });

  it('logs submit, and verify as well when Kaprodi self-verifies', async () => {
    const id = await insertEwmp(ownDosenId);
    getSessionUser.mockResolvedValue(actor('kaprodi-s', ['kaprodi']));

    await submitEntryAction({ entityType: 'ewmp', id, rowVersion: 1 });

    const actions = (await db.select().from(auditLogTable).where(eq(auditLogTable.entityId, id))).map((entry) => entry.action);
    expect(actions).toContain('submit');
    expect(actions).toContain('verify');
  });

  it('records the real actor on every audit row', async () => {
    const id = await insertEwmp(ownDosenId);

    await submitEntryAction({ entityType: 'ewmp', id, rowVersion: 1 });

    // The fixture's own insert runs outside `withActor`, so its trigger row carries a null
    // actor by design. What matters is that everything the action wrote names the real actor.
    const rows = await db.select().from(auditLogTable).where(eq(auditLogTable.entityId, id));
    const written = rows.filter((row) => row.action !== 'insert');
    expect(written.length).toBeGreaterThan(0);
    expect(written.every((row) => row.actorUserId === 'adminprodi-s')).toBe(true);
  });

  it('refuses a validation error and writes nothing', async () => {
    const id = await insertEwmp(ownDosenId, { sksPsSendiri: null, sksPenelitian: null });

    const result = await submitEntryAction({ entityType: 'ewmp', id, rowVersion: 1 });

    expect(result).toMatchObject({ ok: false, code: 'VALIDATION_FAILED' });
    if (result.ok) return;
    expect(result.violations?.some((violation) => violation.ruleId === 'V-01')).toBe(true);
    const [row] = await db.select().from(ewmpTable).where(eq(ewmpTable.id, id));
    expect(row).toMatchObject({ status: 'draft', rowVersion: 1 });
  });

  it('refuses a stale rowVersion', async () => {
    const id = await insertEwmp(ownDosenId);

    expect(await submitEntryAction({ entityType: 'ewmp', id, rowVersion: 7 })).toMatchObject({ ok: false, code: 'CONFLICT' });
    const [row] = await db.select().from(ewmpTable).where(eq(ewmpTable.id, id));
    expect(row?.status).toBe('draft');
  });

  it('lets a DTPR submit their own row but not another lecturer’s', async () => {
    const own = await insertEwmp(ownDosenId);
    const other = await insertEwmp(otherDosenId);
    getSessionUser.mockResolvedValue(actor('dtpr-s', ['dtpr'], ownDosenId));

    expect((await submitEntryAction({ entityType: 'ewmp', id: own, rowVersion: 1 })).ok).toBe(true);
    expect(await submitEntryAction({ entityType: 'ewmp', id: other, rowVersion: 1 })).toMatchObject({ ok: false, code: 'FORBIDDEN' });
  });

  it('refuses a DTPR on a prodi-owned entity', async () => {
    const [row] = await db.insert(pimpinanUnitTable).values({ prodiId, periodId, unitKerja: 'UPPS', namaKetua: 'Ketua A' }).returning({ id: pimpinanUnitTable.id });
    getSessionUser.mockResolvedValue(actor('dtpr-s', ['dtpr'], ownDosenId));

    expect(await submitEntryAction({ entityType: 'pimpinan_unit', id: row!.id, rowVersion: 1 })).toMatchObject({ ok: false, code: 'FORBIDDEN' });
  });

  it('refuses a Dosen and an absent session', async () => {
    const id = await insertEwmp(ownDosenId);

    getSessionUser.mockResolvedValue(actor('dosen-s', ['dosen']));
    expect(await submitEntryAction({ entityType: 'ewmp', id, rowVersion: 1 })).toMatchObject({ ok: false, code: 'FORBIDDEN' });

    getSessionUser.mockResolvedValue(null);
    expect(await submitEntryAction({ entityType: 'ewmp', id, rowVersion: 1 })).toMatchObject({ ok: false, code: 'UNAUTHENTICATED' });
  });

  it('refuses an unknown entry', async () => {
    expect(await submitEntryAction({ entityType: 'ewmp', id: randomUUID(), rowVersion: 1 })).toMatchObject({ ok: false, code: 'NOT_FOUND' });
  });

  it('refuses a soft-deleted entry as not found', async () => {
    const id = await insertEwmp(ownDosenId);
    await db.update(ewmpTable).set({ deletedAt: new Date() }).where(eq(ewmpTable.id, id));

    expect(await submitEntryAction({ entityType: 'ewmp', id, rowVersion: 1 })).toMatchObject({ ok: false, code: 'NOT_FOUND' });
  });

  it('refuses a locked period and a missing one', async () => {
    const id = await insertEwmp(ownDosenId);

    await db.update(lkpsPeriodTable).set({ status: 'locked', lockedAt: new Date() }).where(eq(lkpsPeriodTable.id, periodId));
    expect(await submitEntryAction({ entityType: 'ewmp', id, rowVersion: 1 })).toMatchObject({ ok: false, code: 'PERIOD_LOCKED' });

    await db.delete(ewmpTable);
    await clearEntryTables();
    expect(await submitEntryAction({ entityType: 'ewmp', id, rowVersion: 1 })).toMatchObject({ ok: false, code: 'NO_ACTIVE_PERIOD' });
  });
});
