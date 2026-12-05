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
import { fleksibilitasTable } from '../../../db/tables/fleksibilitas.table';
import { fleksibilitasTahunTable } from '../../../db/tables/fleksibilitas-tahun.table';
import { lkpsPeriodTable } from '../../../db/tables/lkps-period.table';
import { prodiTable } from '../../../db/tables/prodi.table';
import { refOptionTable } from '../../../db/tables/ref-option.table';

const { getSessionUser } = vi.hoisted(() => ({ getSessionUser: vi.fn() }));
vi.mock('../../../auth/get-session-user', () => ({ getSessionUser }));

const { updateFleksibilitasPembelajaranAction } = await import('./update-fleksibilitas-pembelajaran.action');

const db = getTestDb();
let prodiId: string;
let tsYearId: string;
let periodId: string;
let bentukId: string;
let fleksibilitasId: string;

function actor(id: string, roles: SessionUser['roles']): SessionUser {
  return { id, name: `User ${id}`, email: `${id}@test.local`, roles, prodiId, dosenId: null, mustChangePassword: false };
}

async function clearPeriodScopedRows(): Promise<void> {
  await db.delete(fleksibilitasTahunTable);
  await db.delete(fleksibilitasTable);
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
  const [bentuk] = await db.select({ id: refOptionTable.id }).from(refOptionTable).where(eq(refOptionTable.type, 'bentuk_pembelajaran')).limit(1);
  bentukId = bentuk!.id;

  await createTestUserRow({ id: 'adminprodi-flx-usa', email: 'adminprodi-flx-usa@test.local', name: 'Admin Prodi Fleksibilitas USA' });
});

beforeEach(async () => {
  await clearPeriodScopedRows();
  const [period] = await db.insert(lkpsPeriodTable).values({ prodiId, tsYearId, status: 'open', createdBy: 'adminprodi-flx-usa' }).returning({ id: lkpsPeriodTable.id });
  periodId = period!.id;

  getSessionUser.mockResolvedValue(actor('adminprodi-flx-usa', ['admin_prodi']));

  const [row] = await db.insert(fleksibilitasTable).values({ prodiId, labelCustom: 'Draf Awal', status: 'draft' }).returning({ id: fleksibilitasTable.id });
  fleksibilitasId = row!.id;
});

afterAll(clearPeriodScopedRows);

describe('updateFleksibilitasPembelajaranAction', () => {
  it('requires both id and rowVersion', async () => {
    expect(await updateFleksibilitasPembelajaranAction({ intent: 'draft', labelCustom: 'X' })).toMatchObject({ ok: false, code: 'INVALID_INPUT' });
    expect(await updateFleksibilitasPembelajaranAction({ intent: 'draft', id: fleksibilitasId, labelCustom: 'X' })).toMatchObject({ ok: false, code: 'INVALID_INPUT' });
  });

  it('switches an existing row from "Lainnya" to a reference option', async () => {
    const result = await updateFleksibilitasPembelajaranAction({ intent: 'draft', id: fleksibilitasId, rowVersion: 1, bentukId });

    expect(result).toMatchObject({ ok: true, data: { rowVersion: 2 } });
    const [row] = await db.select().from(fleksibilitasTable).where(eq(fleksibilitasTable.id, fleksibilitasId));
    expect(row).toMatchObject({ bentukId, labelCustom: null });
  });

  it('refuses a stale row version (PRD §7.2 rule 5)', async () => {
    const result = await updateFleksibilitasPembelajaranAction({ intent: 'draft', id: fleksibilitasId, rowVersion: 99, labelCustom: 'Baru' });

    expect(result).toMatchObject({ ok: false, code: 'CONFLICT' });
  });

  it('refuses an id from another prodi as not found', async () => {
    const result = await updateFleksibilitasPembelajaranAction({ intent: 'draft', id: '11111111-1111-4111-8111-111111111111', rowVersion: 1, labelCustom: 'X' });

    expect(result).toMatchObject({ ok: false, code: 'NOT_FOUND' });
  });

  it('refuses a locked period', async () => {
    await db.update(lkpsPeriodTable).set({ status: 'locked', lockedAt: new Date() }).where(eq(lkpsPeriodTable.id, periodId));

    expect(await updateFleksibilitasPembelajaranAction({ intent: 'draft', id: fleksibilitasId, rowVersion: 1, labelCustom: 'X' })).toMatchObject({ ok: false, code: 'PERIOD_LOCKED' });
  });
});
