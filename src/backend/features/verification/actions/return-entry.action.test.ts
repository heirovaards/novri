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
import { pimpinanUnitTable } from '../../../db/tables/pimpinan-unit.table';
import { auditLogTable } from '../../../db/tables/audit-log.table';

const { getSessionUser } = vi.hoisted(() => ({ getSessionUser: vi.fn() }));
vi.mock('../../../auth/get-session-user', () => ({ getSessionUser }));

const { returnEntryAction } = await import('./return-entry.action');

const db = getTestDb();
let prodiId: string;
let tsYearId: string;
let periodId: string;

const note = 'Mohon lengkapi tupoksi dan periode jabatan.';

function actor(id: string, roles: SessionUser['roles']): SessionUser {
  return { id, name: `User ${id}`, email: `${id}@test.local`, roles, prodiId: 'unused', dosenId: null, mustChangePassword: false };
}

async function insertPimpinan(values: Partial<typeof pimpinanUnitTable.$inferInsert> = {}): Promise<string> {
  const [row] = await db
    .insert(pimpinanUnitTable)
    .values({ prodiId, periodId, unitKerja: 'UPPS', namaKetua: 'Ketua A', status: 'submitted', submittedAt: new Date(), submittedBy: 'adminprodi-r', ...values })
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
  await createTestUserRow({ id: 'kaprodi-r', email: 'kaprodi-r@test.local', name: 'Kaprodi R' });
  await createTestUserRow({ id: 'adminprodi-r', email: 'adminprodi-r@test.local', name: 'Admin Prodi R' });
});

beforeEach(async () => {
  await db.delete(auditLogTable);
  await db.delete(pimpinanUnitTable);
  await clearEntryTables();

  const [period] = await db.insert(lkpsPeriodTable).values({ prodiId, tsYearId, status: 'open', createdBy: 'kaprodi-r' }).returning({ id: lkpsPeriodTable.id });
  periodId = period!.id;

  getSessionUser.mockResolvedValue(actor('kaprodi-r', ['kaprodi']));
});

// Clearing only in beforeEach leaves the last test's rows behind, and every later file that
// deletes lkps_period then dies on a live FK — in files this one never touched.
afterAll(async () => {
  await db.delete(auditLogTable);
  await db.delete(pimpinanUnitTable);
  await clearEntryTables();
});

describe('returnEntryAction', () => {
  it('returns a submitted entry with its note', async () => {
    const id = await insertPimpinan();

    expect((await returnEntryAction({ entityType: 'pimpinan_unit', id, rowVersion: 1, note })).ok).toBe(true);

    const [row] = await db.select().from(pimpinanUnitTable).where(eq(pimpinanUnitTable.id, id));
    expect(row).toMatchObject({ status: 'returned', returnNote: note, rowVersion: 2 });
  });

  it('clears any previous verification (PRD §7.2 rule 2)', async () => {
    const id = await insertPimpinan({ verifiedAt: new Date(), verifiedBy: 'kaprodi-r', selfVerified: true });

    await returnEntryAction({ entityType: 'pimpinan_unit', id, rowVersion: 1, note });

    const [row] = await db.select().from(pimpinanUnitTable).where(eq(pimpinanUnitTable.id, id));
    expect(row).toMatchObject({ status: 'returned', verifiedAt: null, verifiedBy: null, selfVerified: false });
  });

  it('logs the return against the real actor', async () => {
    const id = await insertPimpinan();

    await returnEntryAction({ entityType: 'pimpinan_unit', id, rowVersion: 1, note });

    const rows = await db.select().from(auditLogTable).where(eq(auditLogTable.action, 'return'));
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ actorUserId: 'kaprodi-r', entityType: 'pimpinan_unit', entityId: id });
  });

  it('rejects a note under 10 characters and writes nothing', async () => {
    const id = await insertPimpinan();

    const result = await returnEntryAction({ entityType: 'pimpinan_unit', id, rowVersion: 1, note: 'Kurang' });

    expect(result.ok).toBe(false);
    const [row] = await db.select().from(pimpinanUnitTable).where(eq(pimpinanUnitTable.id, id));
    expect(row).toMatchObject({ status: 'submitted', returnNote: null });
  });

  it('rejects a note that is only whitespace past the minimum', async () => {
    const id = await insertPimpinan();

    expect((await returnEntryAction({ entityType: 'pimpinan_unit', id, rowVersion: 1, note: '          ' })).ok).toBe(false);
  });

  it('refuses an entry that is not submitted', async () => {
    const id = await insertPimpinan({ status: 'draft', submittedAt: null, submittedBy: null });

    expect(await returnEntryAction({ entityType: 'pimpinan_unit', id, rowVersion: 1, note })).toMatchObject({ ok: false, code: 'CONFLICT' });
  });

  it('refuses a stale rowVersion', async () => {
    const id = await insertPimpinan();

    expect(await returnEntryAction({ entityType: 'pimpinan_unit', id, rowVersion: 4, note })).toMatchObject({ ok: false, code: 'CONFLICT' });
  });

  it('refuses anyone but Kaprodi', async () => {
    const id = await insertPimpinan();
    getSessionUser.mockResolvedValue(actor('adminprodi-r', ['admin_prodi']));

    expect(await returnEntryAction({ entityType: 'pimpinan_unit', id, rowVersion: 1, note })).toMatchObject({ ok: false, code: 'FORBIDDEN' });
  });

  it('refuses an unknown entry', async () => {
    expect(await returnEntryAction({ entityType: 'pimpinan_unit', id: randomUUID(), rowVersion: 1, note })).toMatchObject({ ok: false, code: 'NOT_FOUND' });
  });

  it('refuses a locked period and a missing one', async () => {
    const id = await insertPimpinan();

    await db.update(lkpsPeriodTable).set({ status: 'locked', lockedAt: new Date() }).where(eq(lkpsPeriodTable.id, periodId));
    expect(await returnEntryAction({ entityType: 'pimpinan_unit', id, rowVersion: 1, note })).toMatchObject({ ok: false, code: 'PERIOD_LOCKED' });

    await db.delete(pimpinanUnitTable);
    await clearEntryTables();
    expect(await returnEntryAction({ entityType: 'pimpinan_unit', id, rowVersion: 1, note })).toMatchObject({ ok: false, code: 'NO_ACTIVE_PERIOD' });
  });
});
