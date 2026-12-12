import { randomUUID } from 'node:crypto';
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

const { getTimPenyusunQuery } = await import('./get-tim-penyusun.query');

const db = getTestDb();
let prodiId: string;
let tsYearId: string;
let periodId: string;
let dosenId: string;

function actor(id: string, roles: SessionUser['roles']): SessionUser {
  return { id, name: `User ${id}`, email: `${id}@test.local`, roles, prodiId, dosenId: null, mustChangePassword: false };
}

async function insertMember(values: Partial<typeof timPenyusunTable.$inferInsert>): Promise<string> {
  const [row] = await db
    .insert(timPenyusunTable)
    .values({ prodiId, periodId, status: 'draft', ...values })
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
  await createTestUserRow({ id: 'kaprodi-idp-gtp', email: 'kaprodi-idp-gtp@test.local', name: 'Kaprodi IDP GTP' });
  await createTestUserRow({ id: 'dosen-idp-gtp', email: 'dosen-idp-gtp@test.local', name: 'Dosen IDP GTP' });
});

beforeEach(async () => {
  await clearPeriodScopedRows();
  const [period] = await db
    .insert(lkpsPeriodTable)
    .values({ prodiId, tsYearId, status: 'open', createdBy: 'kaprodi-idp-gtp' })
    .returning({ id: lkpsPeriodTable.id });
  periodId = period!.id;
  const [dosen] = await db.insert(dosenTable).values({ prodiId, nidn: '0401019031', nama: '[Nama Dosen 1]' }).returning({ id: dosenTable.id });
  dosenId = dosen!.id;

  getSessionUser.mockResolvedValue(actor('kaprodi-idp-gtp', ['kaprodi']));
});

afterAll(clearPeriodScopedRows);

describe('getTimPenyusunQuery', () => {
  it('returns the member the form has to fill', async () => {
    const id = await insertMember({
      nama: '[Nama Dosen 1]',
      nidn: '0401019031',
      jabatan: 'Ketua Tim',
      tanggalPengisian: '2026-02-01',
      sudahTandaTangan: true,
      dosenId,
      status: 'returned',
      returnNote: 'NIDN belum sesuai.',
    });

    expect(await getTimPenyusunQuery(id)).toEqual({
      id,
      dosenId,
      nama: '[Nama Dosen 1]',
      nidn: '0401019031',
      jabatan: 'Ketua Tim',
      tanggalPengisian: '2026-02-01',
      sudahTandaTangan: true,
      status: 'returned',
      rowVersion: 1,
      returnNote: 'NIDN belum sesuai.',
    });
  });

  it('returns null for an unknown and for a deleted member', async () => {
    expect(await getTimPenyusunQuery(randomUUID())).toBeNull();

    const id = await insertMember({ nama: 'Dihapus', deletedAt: new Date() });
    expect(await getTimPenyusunQuery(id)).toBeNull();
  });

  it('answers for a member of a locked period', async () => {
    const id = await insertMember({ nama: '[Nama Dosen 1]' });
    await db.update(lkpsPeriodTable).set({ status: 'locked', lockedAt: new Date() }).where(eq(lkpsPeriodTable.id, periodId));

    expect(await getTimPenyusunQuery(id)).toMatchObject({ id });
  });

  it('allows every signed-in role and turns an unauthenticated reader away', async () => {
    const id = await insertMember({ nama: '[Nama Dosen 1]' });
    getSessionUser.mockResolvedValue(actor('dosen-idp-gtp', ['dosen']));

    await expect(getTimPenyusunQuery(id)).resolves.toBeDefined();

    getSessionUser.mockResolvedValue(null);
    await expect(getTimPenyusunQuery(id)).rejects.toThrow();
  });
});
