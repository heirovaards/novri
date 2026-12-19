import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { kemampuanLulusanOptions } from '@shared/constants/kemampuan-lulusan-options';
import type { SessionUser } from '@shared/types/session-user.type';
import { getTestDb } from '../../../../../tests/helpers/get-test-db';
import { clearEntryTables } from '../../../../../tests/helpers/clear-entry-tables';
import { createTestUserRow } from '../../../../../tests/helpers/create-test-user-row';
import { seedOrganisation } from '../../../db/seed/seed-organisation';
import { seedAcademicYears } from '../../../db/seed/seed-academic-years';
import { academicYearTable } from '../../../db/tables/academic-year.table';
import { kepuasanItemTable } from '../../../db/tables/kepuasan-item.table';
import { kepuasanSurveyTable } from '../../../db/tables/kepuasan-survey.table';
import { lkpsPeriodTable } from '../../../db/tables/lkps-period.table';
import { prodiTable } from '../../../db/tables/prodi.table';

const { getSessionUser } = vi.hoisted(() => ({ getSessionUser: vi.fn() }));
vi.mock('../../../auth/get-session-user', () => ({ getSessionUser }));

const { getKepuasanPenggunaQuery } = await import('./get-kepuasan-pengguna.query');

const db = getTestDb();
let prodiId: string;
let tsYearId: string;
let ts1YearId: string;

function actor(id: string, roles: SessionUser['roles']): SessionUser {
  return { id, name: `User ${id}`, email: `${id}@test.local`, roles, prodiId, dosenId: null, mustChangePassword: false };
}

async function clearScopedRows(): Promise<void> {
  await db.delete(kepuasanItemTable);
  await db.delete(kepuasanSurveyTable);
  await clearEntryTables();
}

beforeAll(async () => {
  await seedOrganisation(db);
  await seedAcademicYears(db);
  const [prodi] = await db.select({ id: prodiTable.id }).from(prodiTable).limit(1);
  prodiId = prodi!.id;
  const years = await db.select({ id: academicYearTable.id }).from(academicYearTable).orderBy(academicYearTable.label).limit(5);
  ts1YearId = years[3]!.id;
  tsYearId = years[4]!.id;
  await createTestUserRow({ id: 'kaprodi-kpg', email: 'kaprodi-kpg@test.local', name: 'Kaprodi KPG' });
  await createTestUserRow({ id: 'dosen-kpg', email: 'dosen-kpg@test.local', name: 'Dosen KPG' });
});

beforeEach(async () => {
  await clearScopedRows();
  await db.insert(lkpsPeriodTable).values({ prodiId, tsYearId, status: 'open', createdBy: 'kaprodi-kpg' });
  getSessionUser.mockResolvedValue(actor('kaprodi-kpg', ['kaprodi']));
});

afterAll(clearScopedRows);

describe('getKepuasanPenggunaQuery', () => {
  it('returns null when TS has no survey row yet', async () => {
    expect(await getKepuasanPenggunaQuery()).toBeNull();
  });

  it('returns null when the prodi has no active period at all', async () => {
    await clearEntryTables();
    expect(await getKepuasanPenggunaQuery()).toBeNull();
  });

  it('returns the TS survey with all seven items in kemampuanLulusanOptions order, filling a missing one with nulls', async () => {
    const [survey] = await db.insert(kepuasanSurveyTable).values({ prodiId, academicYearId: tsYearId, jumlahResponden: 40, status: 'submitted' }).returning({ id: kepuasanSurveyTable.id });

    // Only the first kemampuan gets a row; the other six are left unwritten on purpose.
    await db.insert(kepuasanItemTable).values({
      surveyId: survey!.id,
      kemampuan: kemampuanLulusanOptions[0],
      pctSangatBaik: '40.00',
      pctBaik: '30.00',
      pctCukup: '20.00',
      pctKurang: '10.00',
      rencanaTindakLanjut: 'Tingkatkan pelatihan.',
    });

    const detail = await getKepuasanPenggunaQuery();

    expect(detail).toMatchObject({ status: 'submitted', rowVersion: 1, returnNote: null, jumlahResponden: 40 });
    expect(detail!.items).toHaveLength(kemampuanLulusanOptions.length);
    expect(detail!.items.map((item) => item.kemampuan)).toEqual(kemampuanLulusanOptions);
    expect(detail!.items[0]).toMatchObject({ pctSangatBaik: 40, pctBaik: 30, pctCukup: 20, pctKurang: 10, rencanaTindakLanjut: 'Tingkatkan pelatihan.' });
    expect(detail!.items[1]).toMatchObject({ pctSangatBaik: null, pctBaik: null, pctCukup: null, pctKurang: null, rencanaTindakLanjut: null });
  });

  it('carries the return note so the form can show it to the owner', async () => {
    await db.insert(kepuasanSurveyTable).values({ prodiId, academicYearId: tsYearId, status: 'returned', returnNote: 'Persentase belum sesuai.' });
    expect(await getKepuasanPenggunaQuery()).toMatchObject({ status: 'returned', returnNote: 'Persentase belum sesuai.' });
  });

  it('ignores a deleted row and a row of another academic year', async () => {
    await db.insert(kepuasanSurveyTable).values({ prodiId, academicYearId: tsYearId, deletedAt: new Date() });
    expect(await getKepuasanPenggunaQuery()).toBeNull();

    await db.insert(kepuasanSurveyTable).values({ prodiId, academicYearId: ts1YearId, jumlahResponden: 10 });
    expect(await getKepuasanPenggunaQuery()).toBeNull();
  });

  it('allows every signed-in role and turns an unauthenticated reader away', async () => {
    getSessionUser.mockResolvedValue(actor('dosen-kpg', ['dosen']));
    await expect(getKepuasanPenggunaQuery()).resolves.toBeDefined();

    getSessionUser.mockResolvedValue(null);
    await expect(getKepuasanPenggunaQuery()).rejects.toThrow();
  });
});
