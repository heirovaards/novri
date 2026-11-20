import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type { SessionUser } from '@shared/types/session-user.type';
import { getTestDb } from '../../../../../tests/helpers/get-test-db';
import { clearEntryTables } from '../../../../../tests/helpers/clear-entry-tables';
import { createTestUserRow } from '../../../../../tests/helpers/create-test-user-row';
import { seedOrganisation } from '../../../db/seed/seed-organisation';
import { seedAcademicYears } from '../../../db/seed/seed-academic-years';
import { academicYearTable } from '../../../db/tables/academic-year.table';
import { dosenTable } from '../../../db/tables/dosen.table';
import { lkpsPeriodTable } from '../../../db/tables/lkps-period.table';
import { prodiTable } from '../../../db/tables/prodi.table';
import { timPenyusunTable } from '../../../db/tables/tim-penyusun.table';

const { getSessionUser } = vi.hoisted(() => ({ getSessionUser: vi.fn() }));
vi.mock('../../../auth/get-session-user', () => ({ getSessionUser }));

const { createTimPenyusunAction } = await import('./create-tim-penyusun.action');

const db = getTestDb();
let prodiId: string;
let tsYearId: string;
let periodId: string;
let dosenId: string;

function actor(id: string, roles: SessionUser['roles'], linkedDosenId: string | null = null): SessionUser {
  return { id, name: `User ${id}`, email: `${id}@test.local`, roles, prodiId, dosenId: linkedDosenId, mustChangePassword: false };
}

/** Every field PRD §8.3 marks required on "Ajukan". */
const completeMember = { nama: '[Nama Dosen 1]', nidn: '0401019020', jabatan: 'Ketua Tim', tanggalPengisian: '2026-02-01' };

async function clearPeriodScopedRows(): Promise<void> {
  await db.delete(timPenyusunTable);
  await db.delete(dosenTable);
  await clearEntryTables();
}

beforeAll(async () => {
  await seedOrganisation(db);
  await seedAcademicYears(db);
  const [prodi] = await db.select({ id: prodiTable.id }).from(prodiTable).limit(1);
  prodiId = prodi!.id;
  const years = await db.select({ id: academicYearTable.id }).from(academicYearTable).orderBy(academicYearTable.label).limit(5);
  tsYearId = years[4]!.id;
  await createTestUserRow({ id: 'kaprodi-idp-tpc', email: 'kaprodi-idp-tpc@test.local', name: 'Kaprodi IDP TPC' });
  await createTestUserRow({ id: 'adminprodi-idp-tpc', email: 'adminprodi-idp-tpc@test.local', name: 'Admin Prodi IDP TPC' });
  await createTestUserRow({ id: 'dosen-idp-tpc', email: 'dosen-idp-tpc@test.local', name: 'Dosen IDP TPC' });
});

beforeEach(async () => {
  await clearPeriodScopedRows();
  const [period] = await db
    .insert(lkpsPeriodTable)
    .values({ prodiId, tsYearId, status: 'open', createdBy: 'kaprodi-idp-tpc' })
    .returning({ id: lkpsPeriodTable.id });
  periodId = period!.id;
  const [dosen] = await db.insert(dosenTable).values({ prodiId, nidn: '0401019020', nama: '[Nama Dosen 1]' }).returning({ id: dosenTable.id });
  dosenId = dosen!.id;

  getSessionUser.mockResolvedValue(actor('adminprodi-idp-tpc', ['admin_prodi']));
});

afterAll(clearPeriodScopedRows);

describe('createTimPenyusunAction', () => {
  it('creates a draft from Nama alone', async () => {
    const result = await createTimPenyusunAction({ intent: 'draft', nama: '[Nama Dosen 1]' });

    expect(result).toMatchObject({ ok: true, data: { status: 'draft', rowVersion: 1 } });
    const [row] = await db.select().from(timPenyusunTable);
    expect(row).toMatchObject({ periodId, prodiId, nama: '[Nama Dosen 1]', dosenId: null, nidn: null, sudahTandaTangan: false });
  });

  it('keeps the linked Dosen when the form picked one', async () => {
    await createTimPenyusunAction({ intent: 'draft', nama: '[Nama Dosen 1]', dosenId });

    const [row] = await db.select().from(timPenyusunTable);
    expect(row?.dosenId).toBe(dosenId);
  });

  it('submits a complete member', async () => {
    const result = await createTimPenyusunAction({ intent: 'submit', ...completeMember, dosenId, sudahTandaTangan: true });

    expect(result).toMatchObject({ ok: true, data: { status: 'submitted' } });
    const [row] = await db.select().from(timPenyusunTable);
    expect(row).toMatchObject({ status: 'submitted', jabatan: 'Ketua Tim', tanggalPengisian: '2026-02-01', sudahTandaTangan: true });
  });

  it('lands a Kaprodi submit on verified (D-12)', async () => {
    getSessionUser.mockResolvedValue(actor('kaprodi-idp-tpc', ['kaprodi']));

    const result = await createTimPenyusunAction({ intent: 'submit', ...completeMember });

    expect(result).toMatchObject({ ok: true, data: { status: 'verified' } });
  });

  it('allows several members in one period', async () => {
    await createTimPenyusunAction({ intent: 'draft', nama: '[Nama Dosen 1]', jabatan: 'Ketua Tim' });
    await createTimPenyusunAction({ intent: 'draft', nama: '[Nama Dosen 2]', jabatan: 'Anggota' });

    expect(await db.select().from(timPenyusunTable)).toHaveLength(2);
  });

  it('refuses a submit with a required field missing and an invalid date', async () => {
    expect(await createTimPenyusunAction({ intent: 'submit', nama: '[Nama Dosen 1]' })).toMatchObject({ ok: false, code: 'INVALID_INPUT' });
    expect(await createTimPenyusunAction({ intent: 'draft', nama: '[Nama Dosen 1]', tanggalPengisian: '01-02-2026' })).toMatchObject({ ok: false, code: 'INVALID_INPUT' });
  });

  it('refuses a Dosen and an absent session', async () => {
    getSessionUser.mockResolvedValue(actor('dosen-idp-tpc', ['dosen']));
    expect(await createTimPenyusunAction({ intent: 'draft', nama: 'X' })).toMatchObject({ ok: false, code: 'FORBIDDEN' });

    getSessionUser.mockResolvedValue(null);
    expect(await createTimPenyusunAction({ intent: 'draft', nama: 'X' })).toMatchObject({ ok: false, code: 'UNAUTHENTICATED' });
  });

  it('refuses a locked period and a missing one', async () => {
    await db.update(lkpsPeriodTable).set({ status: 'locked', lockedAt: new Date() }).where(eq(lkpsPeriodTable.id, periodId));
    expect(await createTimPenyusunAction({ intent: 'draft', nama: 'X' })).toMatchObject({ ok: false, code: 'PERIOD_LOCKED' });

    await clearEntryTables();
    expect(await createTimPenyusunAction({ intent: 'draft', nama: 'X' })).toMatchObject({ ok: false, code: 'NO_ACTIVE_PERIOD' });
  });
});
