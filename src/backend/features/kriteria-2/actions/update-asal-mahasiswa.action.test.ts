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
import { mhsAsalTable } from '../../../db/tables/mhs-asal.table';
import { mhsAsalTahunTable } from '../../../db/tables/mhs-asal-tahun.table';
import { prodiTable } from '../../../db/tables/prodi.table';

const { getSessionUser } = vi.hoisted(() => ({ getSessionUser: vi.fn() }));
vi.mock('../../../auth/get-session-user', () => ({ getSessionUser }));

const { updateAsalMahasiswaAction } = await import('./update-asal-mahasiswa.action');

const db = getTestDb();
let prodiId: string;
let tsYearId: string;
let periodId: string;
let mhsAsalId: string;

function actor(id: string, roles: SessionUser['roles']): SessionUser {
  return { id, name: `User ${id}`, email: `${id}@test.local`, roles, prodiId, dosenId: null, mustChangePassword: false };
}

async function clearPeriodScopedRows(): Promise<void> {
  await db.delete(mhsAsalTahunTable);
  await db.delete(mhsAsalTable);
  await clearEntryTables();
}

beforeAll(async () => {
  await seedOrganisation(db);
  await seedAcademicYears(db);
  const [prodi] = await db.select({ id: prodiTable.id }).from(prodiTable).limit(1);
  prodiId = prodi!.id;
  const [ts] = await db.select({ id: academicYearTable.id }).from(academicYearTable).where(eq(academicYearTable.startYear, 2025)).limit(1);
  tsYearId = ts!.id;

  await createTestUserRow({ id: 'adminprodi-asal-usa', email: 'adminprodi-asal-usa@test.local', name: 'Admin Prodi Asal USA' });
});

beforeEach(async () => {
  await clearPeriodScopedRows();
  const [period] = await db.insert(lkpsPeriodTable).values({ prodiId, tsYearId, status: 'open', createdBy: 'adminprodi-asal-usa' }).returning({ id: lkpsPeriodTable.id });
  periodId = period!.id;

  getSessionUser.mockResolvedValue(actor('adminprodi-asal-usa', ['admin_prodi']));

  const [row] = await db.insert(mhsAsalTable).values({ prodiId, kategori: 'kota_sama', status: 'draft' }).returning({ id: mhsAsalTable.id });
  mhsAsalId = row!.id;
});

afterAll(clearPeriodScopedRows);

describe('updateAsalMahasiswaAction', () => {
  it('requires both id and rowVersion', async () => {
    expect(await updateAsalMahasiswaAction({ intent: 'draft', kategori: 'kota_sama' })).toMatchObject({ ok: false, code: 'INVALID_INPUT' });
    expect(await updateAsalMahasiswaAction({ intent: 'draft', id: mhsAsalId, kategori: 'kota_sama' })).toMatchObject({ ok: false, code: 'INVALID_INPUT' });
  });

  it('changes the category and adds a Rincian on an existing row', async () => {
    const result = await updateAsalMahasiswaAction({ intent: 'draft', id: mhsAsalId, rowVersion: 1, kategori: 'kota_lain', rincian: 'Bandung' });

    expect(result).toMatchObject({ ok: true, data: { rowVersion: 2 } });
    const [row] = await db.select().from(mhsAsalTable).where(eq(mhsAsalTable.id, mhsAsalId));
    expect(row).toMatchObject({ kategori: 'kota_lain', rincian: 'Bandung' });
  });

  it('refuses a stale row version (PRD §7.2 rule 5)', async () => {
    const result = await updateAsalMahasiswaAction({ intent: 'draft', id: mhsAsalId, rowVersion: 99, kategori: 'kota_lain' });

    expect(result).toMatchObject({ ok: false, code: 'CONFLICT' });
  });

  it('refuses an id from another prodi as not found', async () => {
    const result = await updateAsalMahasiswaAction({ intent: 'draft', id: '11111111-1111-4111-8111-111111111111', rowVersion: 1, kategori: 'kota_lain' });

    expect(result).toMatchObject({ ok: false, code: 'NOT_FOUND' });
  });

  it('refuses a locked period', async () => {
    await db.update(lkpsPeriodTable).set({ status: 'locked', lockedAt: new Date() }).where(eq(lkpsPeriodTable.id, periodId));

    expect(await updateAsalMahasiswaAction({ intent: 'draft', id: mhsAsalId, rowVersion: 1, kategori: 'kota_lain' })).toMatchObject({ ok: false, code: 'PERIOD_LOCKED' });
  });
});
