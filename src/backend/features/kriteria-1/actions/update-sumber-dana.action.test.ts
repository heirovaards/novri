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
import { refOptionTable } from '../../../db/tables/ref-option.table';

const { getSessionUser } = vi.hoisted(() => ({ getSessionUser: vi.fn() }));
vi.mock('../../../auth/get-session-user', () => ({ getSessionUser }));

const { updateSumberDanaAction } = await import('./update-sumber-dana.action');

const db = getTestDb();
let prodiId: string;
let tsYearId: string;
let periodId: string;
let hibahId: string;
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
  const [hibah] = await db.select({ id: refOptionTable.id }).from(refOptionTable).where(eq(refOptionTable.type, 'sumber_dana')).limit(1);
  hibahId = hibah!.id;

  await createTestUserRow({ id: 'adminprodi-dana-usd', email: 'adminprodi-dana-usd@test.local', name: 'Admin Prodi Dana USD' });
});

beforeEach(async () => {
  await clearPeriodScopedRows();
  const [period] = await db.insert(lkpsPeriodTable).values({ prodiId, tsYearId, status: 'open', createdBy: 'adminprodi-dana-usd' }).returning({ id: lkpsPeriodTable.id });
  periodId = period!.id;

  getSessionUser.mockResolvedValue(actor('adminprodi-dana-usd', ['admin_prodi']));

  const [row] = await db.insert(danaTable).values({ prodiId, kind: 'sumber', labelCustom: 'Draf Awal', status: 'draft' }).returning({ id: danaTable.id });
  danaId = row!.id;
});

afterAll(clearPeriodScopedRows);

describe('updateSumberDanaAction', () => {
  it('requires both id and rowVersion', async () => {
    expect(await updateSumberDanaAction({ intent: 'draft', labelCustom: 'X' })).toMatchObject({ ok: false, code: 'INVALID_INPUT' });
    expect(await updateSumberDanaAction({ intent: 'draft', id: danaId, labelCustom: 'X' })).toMatchObject({ ok: false, code: 'INVALID_INPUT' });
  });

  it('switches an existing row from "Lainnya" to a reference option', async () => {
    const result = await updateSumberDanaAction({ intent: 'draft', id: danaId, rowVersion: 1, kategoriId: hibahId });

    expect(result).toMatchObject({ ok: true, data: { rowVersion: 2 } });
    const [row] = await db.select().from(danaTable).where(eq(danaTable.id, danaId));
    expect(row).toMatchObject({ kategoriId: hibahId, labelCustom: null });
  });

  it('refuses a stale row version (PRD §7.2 rule 5)', async () => {
    const result = await updateSumberDanaAction({ intent: 'draft', id: danaId, rowVersion: 99, labelCustom: 'Baru' });

    expect(result).toMatchObject({ ok: false, code: 'CONFLICT' });
  });

  it('refuses an id from another prodi as not found', async () => {
    const result = await updateSumberDanaAction({ intent: 'draft', id: '11111111-1111-4111-8111-111111111111', rowVersion: 1, labelCustom: 'X' });

    expect(result).toMatchObject({ ok: false, code: 'NOT_FOUND' });
  });

  it('refuses a locked period', async () => {
    await db.update(lkpsPeriodTable).set({ status: 'locked', lockedAt: new Date() }).where(eq(lkpsPeriodTable.id, periodId));

    expect(await updateSumberDanaAction({ intent: 'draft', id: danaId, rowVersion: 1, labelCustom: 'X' })).toMatchObject({ ok: false, code: 'PERIOD_LOCKED' });
  });
});
