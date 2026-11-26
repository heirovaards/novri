import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type { SessionUser } from '@shared/types/session-user.type';
import { getTestDb } from '../../../../../tests/helpers/get-test-db';
import { clearEntryTables } from '../../../../../tests/helpers/clear-entry-tables';
import { createTestUserRow } from '../../../../../tests/helpers/create-test-user-row';
import { seedAcademicYears } from '../../../db/seed/seed-academic-years';
import { seedOrganisation } from '../../../db/seed/seed-organisation';
import { seedReferenceLists } from '../../../db/seed/seed-reference-lists';
import { academicYearTable } from '../../../db/tables/academic-year.table';
import { danaTable } from '../../../db/tables/dana.table';
import { danaTahunTable } from '../../../db/tables/dana-tahun.table';
import { lkpsPeriodTable } from '../../../db/tables/lkps-period.table';
import { prodiTable } from '../../../db/tables/prodi.table';

const { getSessionUser } = vi.hoisted(() => ({ getSessionUser: vi.fn() }));
vi.mock('../../../auth/get-session-user', () => ({ getSessionUser }));

const { updatePenggunaanDanaAction } = await import('./update-penggunaan-dana.action');

const db = getTestDb();
let prodiId: string;
let tsYearId: string;
let periodId: string;
let danaId: string;

function actor(id: string, roles: SessionUser['roles']): SessionUser {
  return { id, name: `User ${id}`, email: `${id}@test.local`, roles, prodiId, dosenId: null, mustChangePassword: false };
}

async function clearPeriodScopedRows(): Promise<void> {
  await db.delete(danaTahunTable);
  await db.delete(danaTable);
  await clearEntryTables();
}

beforeAll(async () => {
  await seedOrganisation(db);
  await seedAcademicYears(db);
  await seedReferenceLists(db);
  const [prodi] = await db.select({ id: prodiTable.id }).from(prodiTable).limit(1);
  prodiId = prodi!.id;
  const [ts] = await db.select({ id: academicYearTable.id }).from(academicYearTable).where(eq(academicYearTable.startYear, 2025)).limit(1);
  tsYearId = ts!.id;

  await createTestUserRow({ id: 'adminprodi-dana-upd', email: 'adminprodi-dana-upd@test.local', name: 'Admin Prodi Dana UPD' });
});

beforeEach(async () => {
  await clearPeriodScopedRows();
  const [period] = await db.insert(lkpsPeriodTable).values({ prodiId, tsYearId, status: 'open', createdBy: 'adminprodi-dana-upd' }).returning({ id: lkpsPeriodTable.id });
  periodId = period!.id;

  getSessionUser.mockResolvedValue(actor('adminprodi-dana-upd', ['admin_prodi']));

  const [row] = await db.insert(danaTable).values({ prodiId, kind: 'penggunaan', labelCustom: 'Belanja Lama', status: 'draft' }).returning({ id: danaTable.id });
  danaId = row!.id;
});

afterAll(clearPeriodScopedRows);

describe('updatePenggunaanDanaAction', () => {
  it('requires both id and rowVersion', async () => {
    expect(await updatePenggunaanDanaAction({ intent: 'draft', labelCustom: 'X' })).toMatchObject({ ok: false, code: 'INVALID_INPUT' });
  });

  it('updates the custom label and bumps the row version', async () => {
    const result = await updatePenggunaanDanaAction({ intent: 'draft', id: danaId, rowVersion: 1, labelCustom: 'Belanja Baru' });

    expect(result).toMatchObject({ ok: true, data: { rowVersion: 2 } });
    const [row] = await db.select().from(danaTable).where(eq(danaTable.id, danaId));
    expect(row).toMatchObject({ kind: 'penggunaan', labelCustom: 'Belanja Baru' });
  });

  it('refuses a stale row version', async () => {
    expect(await updatePenggunaanDanaAction({ intent: 'draft', id: danaId, rowVersion: 99, labelCustom: 'X' })).toMatchObject({ ok: false, code: 'CONFLICT' });
  });

  it('refuses a locked period', async () => {
    await db.update(lkpsPeriodTable).set({ status: 'locked', lockedAt: new Date() }).where(eq(lkpsPeriodTable.id, periodId));

    expect(await updatePenggunaanDanaAction({ intent: 'draft', id: danaId, rowVersion: 1, labelCustom: 'X' })).toMatchObject({ ok: false, code: 'PERIOD_LOCKED' });
  });
});
