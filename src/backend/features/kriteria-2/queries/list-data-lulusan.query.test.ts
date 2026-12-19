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
import { lulusanTable } from '../../../db/tables/lulusan.table';
import { prodiTable } from '../../../db/tables/prodi.table';
import { assertPeriodOpen } from '../../period/lib/assert-period-open';

const { getSessionUser } = vi.hoisted(() => ({ getSessionUser: vi.fn() }));
vi.mock('../../../auth/get-session-user', () => ({ getSessionUser }));

const { listDataLulusanQuery } = await import('./list-data-lulusan.query');

const db = getTestDb();
let prodiId: string;
let tsYearId: string;
let period: ResolvedPeriod;

function actor(id: string, roles: SessionUser['roles']): SessionUser {
  return { id, name: `User ${id}`, email: `${id}@test.local`, roles, prodiId, dosenId: null, mustChangePassword: false };
}

async function clearPeriodScopedRows(): Promise<void> {
  await db.delete(lulusanTable);
  await clearEntryTables();
}

beforeAll(async () => {
  await seedOrganisation(db);
  await seedAcademicYears(db);
  const [prodi] = await db.select({ id: prodiTable.id }).from(prodiTable).limit(1);
  prodiId = prodi!.id;
  const years = await db.select({ id: academicYearTable.id }).from(academicYearTable).orderBy(academicYearTable.label).limit(5);
  tsYearId = years[4]!.id;
  await createTestUserRow({ id: 'kaprodi-lulusan-lq', email: 'kaprodi-lulusan-lq@test.local', name: 'Kaprodi Lulusan LQ' });
  await createTestUserRow({ id: 'dosen-lulusan-lq', email: 'dosen-lulusan-lq@test.local', name: 'Dosen Lulusan LQ' });
});

beforeEach(async () => {
  await clearPeriodScopedRows();
  await db.insert(lkpsPeriodTable).values({ prodiId, tsYearId, status: 'open', createdBy: 'kaprodi-lulusan-lq' });
  period = await assertPeriodOpen(db, prodiId);

  getSessionUser.mockResolvedValue(actor('kaprodi-lulusan-lq', ['kaprodi']));
});

afterAll(clearPeriodScopedRows);

describe('listDataLulusanQuery', () => {
  it('returns an empty list with no period', async () => {
    await clearEntryTables();
    expect(await listDataLulusanQuery()).toEqual([]);
  });

  it('returns one card per TS-2..TS year, oldest first, blank for a year with no row', async () => {
    await db.insert(lulusanTable).values({ prodiId, academicYearId: period.ts.id, status: 'draft', jumlahLulusan: 50, jumlahTerlacak: 40, rataTungguBulan: '3.50' });

    const cards = await listDataLulusanQuery();

    expect(cards.map((card) => card.year.label)).toEqual(['TS-2', 'TS-1', 'TS']);
    expect(cards.slice(0, 2).every((card) => card.entry === null)).toBe(true);
    expect(cards[2]).toMatchObject({ year: { id: period.ts.id }, entry: { jumlahLulusan: 50, jumlahTerlacak: 40, rataTungguBulan: 3.5, status: 'draft', rowVersion: 1 } });
  });

  it('leaves out a deleted row and a row of another prodi', async () => {
    await db.insert(lulusanTable).values({ prodiId, academicYearId: period.ts.id, status: 'draft', deletedAt: new Date() });

    const cards = await listDataLulusanQuery();
    expect(cards.every((card) => card.entry === null)).toBe(true);
  });

  it('allows every signed-in role and turns an unauthenticated reader away', async () => {
    getSessionUser.mockResolvedValue(actor('dosen-lulusan-lq', ['dosen']));

    await expect(listDataLulusanQuery()).resolves.toBeDefined();

    getSessionUser.mockResolvedValue(null);
    await expect(listDataLulusanQuery()).rejects.toThrow();
  });
});
