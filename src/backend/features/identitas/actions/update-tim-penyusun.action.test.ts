import { eq } from 'drizzle-orm';
import { randomUUID } from 'node:crypto';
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

const { updateTimPenyusunAction } = await import('./update-tim-penyusun.action');

const db = getTestDb();
let prodiId: string;
let tsYearId: string;
let periodId: string;
let dosenId: string;

function actor(id: string, roles: SessionUser['roles'], linkedDosenId: string | null = null): SessionUser {
  return { id, name: `User ${id}`, email: `${id}@test.local`, roles, prodiId, dosenId: linkedDosenId, mustChangePassword: false };
}

async function insertMember(values: Partial<typeof timPenyusunTable.$inferInsert> = {}): Promise<string> {
  const [row] = await db
    .insert(timPenyusunTable)
    .values({ prodiId, periodId, nama: '[Nama Dosen 1]', jabatan: 'Anggota', status: 'draft', ...values })
    .returning({ id: timPenyusunTable.id });
  return row!.id;
}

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
  await createTestUserRow({ id: 'kaprodi-idp-tpu', email: 'kaprodi-idp-tpu@test.local', name: 'Kaprodi IDP TPU' });
  await createTestUserRow({ id: 'adminprodi-idp-tpu', email: 'adminprodi-idp-tpu@test.local', name: 'Admin Prodi IDP TPU' });
});

beforeEach(async () => {
  await clearPeriodScopedRows();
  const [period] = await db
    .insert(lkpsPeriodTable)
    .values({ prodiId, tsYearId, status: 'open', createdBy: 'kaprodi-idp-tpu' })
    .returning({ id: lkpsPeriodTable.id });
  periodId = period!.id;
  const [dosen] = await db.insert(dosenTable).values({ prodiId, nidn: '0401019021', nama: '[Nama Dosen 2]' }).returning({ id: dosenTable.id });
  dosenId = dosen!.id;

  getSessionUser.mockResolvedValue(actor('adminprodi-idp-tpu', ['admin_prodi']));
});

afterAll(clearPeriodScopedRows);

describe('updateTimPenyusunAction', () => {
  it('rewrites the member and bumps its version', async () => {
    const id = await insertMember();

    const result = await updateTimPenyusunAction({ intent: 'draft', id, rowVersion: 1, nama: '[Nama Dosen 2]', jabatan: 'Ketua Tim', nidn: '0401019021', dosenId });

    expect(result).toMatchObject({ ok: true, data: { id, rowVersion: 2 } });
    const [row] = await db.select().from(timPenyusunTable).where(eq(timPenyusunTable.id, id));
    expect(row).toMatchObject({ nama: '[Nama Dosen 2]', jabatan: 'Ketua Tim', nidn: '0401019021', dosenId, rowVersion: 2 });
  });

  it('unlinks the Dosen when the picker is cleared', async () => {
    const id = await insertMember({ dosenId });

    await updateTimPenyusunAction({ intent: 'draft', id, rowVersion: 1, nama: '[Nama Dosen 1]', dosenId: '' });

    const [row] = await db.select().from(timPenyusunTable).where(eq(timPenyusunTable.id, id));
    expect(row?.dosenId).toBeNull();
  });

  it('records the signature flag', async () => {
    const id = await insertMember();

    await updateTimPenyusunAction({ intent: 'draft', id, rowVersion: 1, nama: '[Nama Dosen 1]', sudahTandaTangan: true });

    const [row] = await db.select().from(timPenyusunTable).where(eq(timPenyusunTable.id, id));
    expect(row?.sudahTandaTangan).toBe(true);
  });

  it('submits an existing member once every required field is filled', async () => {
    const id = await insertMember();

    const result = await updateTimPenyusunAction({
      intent: 'submit',
      id,
      rowVersion: 1,
      nama: '[Nama Dosen 1]',
      nidn: '0401019020',
      jabatan: 'Ketua Tim',
      tanggalPengisian: '2026-02-01',
    });

    expect(result).toMatchObject({ ok: true, data: { status: 'submitted' } });
  });

  it('refuses an update without an id or without a version', async () => {
    const id = await insertMember();

    expect(await updateTimPenyusunAction({ intent: 'draft', nama: 'X' })).toMatchObject({ ok: false, code: 'INVALID_INPUT' });
    expect(await updateTimPenyusunAction({ intent: 'draft', id, nama: 'X' })).toMatchObject({ ok: false, code: 'INVALID_INPUT' });
  });

  it('refuses a stale version, an unknown id and a deleted member', async () => {
    const id = await insertMember();

    expect(await updateTimPenyusunAction({ intent: 'draft', id, rowVersion: 7, nama: 'X' })).toMatchObject({ ok: false, code: 'CONFLICT' });
    expect(await updateTimPenyusunAction({ intent: 'draft', id: randomUUID(), rowVersion: 1, nama: 'X' })).toMatchObject({ ok: false, code: 'NOT_FOUND' });

    await db.update(timPenyusunTable).set({ deletedAt: new Date() }).where(eq(timPenyusunTable.id, id));
    expect(await updateTimPenyusunAction({ intent: 'draft', id, rowVersion: 1, nama: 'X' })).toMatchObject({ ok: false, code: 'NOT_FOUND' });
  });

  it('refuses an absent session', async () => {
    const id = await insertMember();
    getSessionUser.mockResolvedValue(null);

    expect(await updateTimPenyusunAction({ intent: 'draft', id, rowVersion: 1, nama: 'X' })).toMatchObject({ ok: false, code: 'UNAUTHENTICATED' });
  });

  it('refuses a locked period', async () => {
    const id = await insertMember();
    await db.update(lkpsPeriodTable).set({ status: 'locked', lockedAt: new Date() }).where(eq(lkpsPeriodTable.id, periodId));

    expect(await updateTimPenyusunAction({ intent: 'draft', id, rowVersion: 1, nama: 'X' })).toMatchObject({ ok: false, code: 'PERIOD_LOCKED' });
  });
});
