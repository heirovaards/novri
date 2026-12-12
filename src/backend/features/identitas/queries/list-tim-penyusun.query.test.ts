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

const { listTimPenyusunQuery } = await import('./list-tim-penyusun.query');

const db = getTestDb();
let prodiId: string;
let tsYearId: string;
let olderYearId: string;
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
  olderYearId = years[3]!.id;
  await createTestUserRow({ id: 'kaprodi-idp-ltp', email: 'kaprodi-idp-ltp@test.local', name: 'Kaprodi IDP LTP' });
  await createTestUserRow({ id: 'dosen-idp-ltp', email: 'dosen-idp-ltp@test.local', name: 'Dosen IDP LTP' });
});

beforeEach(async () => {
  await clearPeriodScopedRows();
  const [period] = await db
    .insert(lkpsPeriodTable)
    .values({ prodiId, tsYearId, status: 'open', createdBy: 'kaprodi-idp-ltp' })
    .returning({ id: lkpsPeriodTable.id });
  periodId = period!.id;
  const [dosen] = await db.insert(dosenTable).values({ prodiId, nidn: '0401019030', nama: '[Nama Dosen 1]' }).returning({ id: dosenTable.id });
  dosenId = dosen!.id;

  getSessionUser.mockResolvedValue(actor('kaprodi-idp-ltp', ['kaprodi']));
});

afterAll(clearPeriodScopedRows);

describe('listTimPenyusunQuery', () => {
  it('returns an empty list with no period and with no members', async () => {
    expect(await listTimPenyusunQuery()).toEqual([]);

    await clearEntryTables();
    expect(await listTimPenyusunQuery()).toEqual([]);
  });

  it('returns the period’s members in entry order, with the linked lecturer’s name', async () => {
    await insertMember({ nama: '[Nama Dosen 1]', nidn: '0401019030', jabatan: 'Ketua Tim', dosenId, tanggalPengisian: '2026-02-01', createdAt: new Date('2026-01-01T00:00:00Z') });
    await insertMember({ nama: '[Nama Dosen 2]', jabatan: 'Anggota', sudahTandaTangan: true, createdAt: new Date('2026-01-02T00:00:00Z') });

    const rows = await listTimPenyusunQuery();

    expect(rows.map((row) => row.jabatan)).toEqual(['Ketua Tim', 'Anggota']);
    expect(rows[0]).toMatchObject({ dosenId, dosenNama: '[Nama Dosen 1]', nidn: '0401019030', tanggalPengisian: '2026-02-01', sudahTandaTangan: false });
    expect(rows[1]).toMatchObject({ dosenId: null, dosenNama: null, sudahTandaTangan: true });
  });

  it('leaves out deleted members and members of another period', async () => {
    await insertMember({ nama: 'Dihapus', deletedAt: new Date() });
    const [older] = await db
      .insert(lkpsPeriodTable)
      .values({ prodiId, tsYearId: olderYearId, status: 'locked', lockedAt: new Date(), createdBy: 'kaprodi-idp-ltp' })
      .returning({ id: lkpsPeriodTable.id });
    await db.insert(timPenyusunTable).values({ prodiId, periodId: older!.id, nama: 'Periode lain' });

    expect(await listTimPenyusunQuery()).toEqual([]);
  });

  it('allows every signed-in role and turns an unauthenticated reader away', async () => {
    getSessionUser.mockResolvedValue(actor('dosen-idp-ltp', ['dosen']));

    await expect(listTimPenyusunQuery()).resolves.toBeDefined();

    getSessionUser.mockResolvedValue(null);
    await expect(listTimPenyusunQuery()).rejects.toThrow();
  });
});
