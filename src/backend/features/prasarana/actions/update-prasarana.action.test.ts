import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type { SessionUser } from '@shared/types/session-user.type';
import { getTestDb } from '../../../../../tests/helpers/get-test-db';
import { clearEntryTables } from '../../../../../tests/helpers/clear-entry-tables';
import { createTestUserRow } from '../../../../../tests/helpers/create-test-user-row';
import { seedAcademicYears } from '../../../db/seed/seed-academic-years';
import { seedOrganisation } from '../../../db/seed/seed-organisation';
import { academicYearTable } from '../../../db/tables/academic-year.table';
import { lkpsPeriodTable } from '../../../db/tables/lkps-period.table';
import { prasaranaTable } from '../../../db/tables/prasarana.table';
import { prodiTable } from '../../../db/tables/prodi.table';

const { getSessionUser } = vi.hoisted(() => ({ getSessionUser: vi.fn() }));
vi.mock('../../../auth/get-session-user', () => ({ getSessionUser }));

const { updatePrasaranaAction } = await import('./update-prasarana.action');

const db = getTestDb();
let prodiId: string;
let tsYearId: string;
let periodId: string;
let prasaranaId: string;

function actor(id: string, roles: SessionUser['roles']): SessionUser {
  return { id, name: `User ${id}`, email: `${id}@test.local`, roles, prodiId, dosenId: null, mustChangePassword: false };
}

async function clearPeriodScopedRows(): Promise<void> {
  await db.delete(prasaranaTable);
  await clearEntryTables();
}

beforeAll(async () => {
  await seedOrganisation(db);
  await seedAcademicYears(db);
  const [prodi] = await db.select({ id: prodiTable.id }).from(prodiTable).limit(1);
  prodiId = prodi!.id;
  const [ts] = await db.select({ id: academicYearTable.id }).from(academicYearTable).where(eq(academicYearTable.startYear, 2025)).limit(1);
  tsYearId = ts!.id;

  await createTestUserRow({ id: 'adminprodi-prasarana-upa', email: 'adminprodi-prasarana-upa@test.local', name: 'Admin Prodi Prasarana UPA' });
});

beforeEach(async () => {
  await clearPeriodScopedRows();
  const [period] = await db.insert(lkpsPeriodTable).values({ prodiId, tsYearId, status: 'open', createdBy: 'adminprodi-prasarana-upa' }).returning({ id: lkpsPeriodTable.id });
  periodId = period!.id;

  getSessionUser.mockResolvedValue(actor('adminprodi-prasarana-upa', ['admin_prodi']));

  const [row] = await db.insert(prasaranaTable).values({ prodiId, nama: 'Laboratorium Jaringan', status: 'draft', usePenelitian: true }).returning({ id: prasaranaTable.id });
  prasaranaId = row!.id;
});

afterAll(clearPeriodScopedRows);

describe('updatePrasaranaAction', () => {
  it('requires both id and rowVersion', async () => {
    expect(await updatePrasaranaAction({ intent: 'draft', nama: 'X' })).toMatchObject({ ok: false, code: 'INVALID_INPUT' });
    expect(await updatePrasaranaAction({ intent: 'draft', id: prasaranaId, nama: 'X' })).toMatchObject({ ok: false, code: 'INVALID_INPUT' });
  });

  it('ticks a second usage on an existing row without touching the first', async () => {
    const result = await updatePrasaranaAction({ intent: 'draft', id: prasaranaId, rowVersion: 1, nama: 'Laboratorium Jaringan', usePenelitian: true, usePendidikan: true });

    expect(result).toMatchObject({ ok: true, data: { rowVersion: 2 } });
    const [row] = await db.select().from(prasaranaTable).where(eq(prasaranaTable.id, prasaranaId));
    expect(row).toMatchObject({ usePenelitian: true, usePendidikan: true, usePkm: false });
  });

  it('un-ticks a usage, leaving the row (and its other usages) in place', async () => {
    const result = await updatePrasaranaAction({ intent: 'draft', id: prasaranaId, rowVersion: 1, nama: 'Laboratorium Jaringan', usePenelitian: false });

    expect(result).toMatchObject({ ok: true });
    const [row] = await db.select().from(prasaranaTable).where(eq(prasaranaTable.id, prasaranaId));
    expect(row).toMatchObject({ id: prasaranaId, usePenelitian: false });
  });

  it('refuses a stale row version (PRD §7.2 rule 5)', async () => {
    const result = await updatePrasaranaAction({ intent: 'draft', id: prasaranaId, rowVersion: 99, nama: 'Baru' });

    expect(result).toMatchObject({ ok: false, code: 'CONFLICT' });
  });

  it('refuses an id from another prodi as not found', async () => {
    const result = await updatePrasaranaAction({ intent: 'draft', id: '11111111-1111-4111-8111-111111111111', rowVersion: 1, nama: 'X' });

    expect(result).toMatchObject({ ok: false, code: 'NOT_FOUND' });
  });

  it('refuses a locked period', async () => {
    await db.update(lkpsPeriodTable).set({ status: 'locked', lockedAt: new Date() }).where(eq(lkpsPeriodTable.id, periodId));

    expect(await updatePrasaranaAction({ intent: 'draft', id: prasaranaId, rowVersion: 1, nama: 'X' })).toMatchObject({ ok: false, code: 'PERIOD_LOCKED' });
  });
});
