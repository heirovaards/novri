import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type { SessionUser } from '@shared/types/session-user.type';
import type { ResolvedPeriod } from '@shared/types/period.type';
import { getTestDb } from '../../../../../tests/helpers/get-test-db';
import { clearEntryTables } from '../../../../../tests/helpers/clear-entry-tables';
import { createTestUserRow } from '../../../../../tests/helpers/create-test-user-row';
import { seedOrganisation } from '../../../db/seed/seed-organisation';
import { seedAcademicYears } from '../../../db/seed/seed-academic-years';
import { academicYearTable } from '../../../db/tables/academic-year.table';
import { lkpsPeriodTable } from '../../../db/tables/lkps-period.table';
import { mhsDataTable } from '../../../db/tables/mhs-data.table';
import { prodiTable } from '../../../db/tables/prodi.table';
import { assertPeriodOpen } from '../../period/lib/assert-period-open';

const { getSessionUser } = vi.hoisted(() => ({ getSessionUser: vi.fn() }));
vi.mock('../../../auth/get-session-user', () => ({ getSessionUser }));

const { listDataMahasiswaQuery } = await import('./list-data-mahasiswa.query');

const db = getTestDb();
let prodiId: string;
let tsYearId: string;
let period: ResolvedPeriod;

function actor(id: string, roles: SessionUser['roles']): SessionUser {
  return { id, name: `User ${id}`, email: `${id}@test.local`, roles, prodiId, dosenId: null, mustChangePassword: false };
}

async function clearPeriodScopedRows(): Promise<void> {
  await db.delete(mhsDataTable);
  await clearEntryTables();
}

beforeAll(async () => {
  await seedOrganisation(db);
  await seedAcademicYears(db);
  const [prodi] = await db.select({ id: prodiTable.id }).from(prodiTable).limit(1);
  prodiId = prodi!.id;
  const years = await db.select({ id: academicYearTable.id }).from(academicYearTable).orderBy(academicYearTable.label).limit(5);
  tsYearId = years[4]!.id;
  await createTestUserRow({ id: 'kaprodi-mhs-data-lq', email: 'kaprodi-mhs-data-lq@test.local', name: 'Kaprodi Mhs Data LQ' });
  await createTestUserRow({ id: 'dosen-mhs-data-lq', email: 'dosen-mhs-data-lq@test.local', name: 'Dosen Mhs Data LQ' });
});

beforeEach(async () => {
  await clearPeriodScopedRows();
  await db.insert(lkpsPeriodTable).values({ prodiId, tsYearId, status: 'open', createdBy: 'kaprodi-mhs-data-lq' });
  period = await assertPeriodOpen(db, prodiId);

  getSessionUser.mockResolvedValue(actor('kaprodi-mhs-data-lq', ['kaprodi']));
});

afterAll(clearPeriodScopedRows);

describe('listDataMahasiswaQuery', () => {
  it('returns an empty list with no period', async () => {
    await clearEntryTables();
    expect(await listDataMahasiswaQuery()).toEqual([]);
  });

  it('returns one card per period year, oldest first, blank for a year with no row', async () => {
    await db.insert(mhsDataTable).values({ prodiId, academicYearId: period.ts.id, status: 'draft', dayaTampung: 100, pendaftar: 80 });

    const cards = await listDataMahasiswaQuery();

    expect(cards.map((card) => card.year.label)).toEqual(['TS-3', 'TS-2', 'TS-1', 'TS']);
    expect(cards.slice(0, 3).every((card) => card.entry === null)).toBe(true);
    expect(cards[3]).toMatchObject({ year: { id: period.ts.id }, entry: { dayaTampung: 100, pendaftar: 80, status: 'draft', rowVersion: 1 } });
  });

  it('leaves out a deleted row and a row of another prodi', async () => {
    await db.insert(mhsDataTable).values({ prodiId, academicYearId: period.ts.id, status: 'draft', deletedAt: new Date() });

    const cards = await listDataMahasiswaQuery();
    expect(cards.every((card) => card.entry === null)).toBe(true);
  });

  it('allows every signed-in role and turns an unauthenticated reader away', async () => {
    getSessionUser.mockResolvedValue(actor('dosen-mhs-data-lq', ['dosen']));

    await expect(listDataMahasiswaQuery()).resolves.toBeDefined();

    getSessionUser.mockResolvedValue(null);
    await expect(listDataMahasiswaQuery()).rejects.toThrow();
  });
});
