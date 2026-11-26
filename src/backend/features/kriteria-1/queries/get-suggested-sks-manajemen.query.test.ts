import { and, eq } from 'drizzle-orm';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type { SessionUser } from '@shared/types/session-user.type';
import { getTestDb } from '../../../../../tests/helpers/get-test-db';
import { clearEntryTables } from '../../../../../tests/helpers/clear-entry-tables';
import { createTestUserRow } from '../../../../../tests/helpers/create-test-user-row';
import { seedAcademicYears } from '../../../db/seed/seed-academic-years';
import { seedOrganisation } from '../../../db/seed/seed-organisation';
import { seedReferenceLists } from '../../../db/seed/seed-reference-lists';
import { academicYearTable } from '../../../db/tables/academic-year.table';
import { dosenTable } from '../../../db/tables/dosen.table';
import { dosenYearTable } from '../../../db/tables/dosen-year.table';
import { lkpsPeriodTable } from '../../../db/tables/lkps-period.table';
import { prodiTable } from '../../../db/tables/prodi.table';
import { refOptionTable } from '../../../db/tables/ref-option.table';

const { getSessionUser } = vi.hoisted(() => ({ getSessionUser: vi.fn() }));
vi.mock('../../../auth/get-session-user', () => ({ getSessionUser }));

const { getSuggestedSksManajemenQuery } = await import('./get-suggested-sks-manajemen.query');

const db = getTestDb();
const USER_ID = 'suggested-sks-query-user';
let prodiId: string;
let tsYearId: string;
let dosenId: string;
let sekretarisPsId: string;

function actor(roles: SessionUser['roles']): SessionUser {
  return { id: USER_ID, name: 'Suggested SKS User', email: `${USER_ID}@test.local`, roles, prodiId, dosenId: null, mustChangePassword: false };
}

beforeAll(async () => {
  await seedOrganisation(db);
  await seedAcademicYears(db);
  await seedReferenceLists(db);
  const [prodi] = await db.select({ id: prodiTable.id }).from(prodiTable).limit(1);
  prodiId = prodi!.id;
  const years = await db.select({ id: academicYearTable.id }).from(academicYearTable).orderBy(academicYearTable.label).limit(5);
  tsYearId = years[4]!.id;
  const [sekretarisPs] = await db.select({ id: refOptionTable.id }).from(refOptionTable).where(and(eq(refOptionTable.type, 'jabatan_struktural'), eq(refOptionTable.label, 'Sekretaris PS')));
  sekretarisPsId = sekretarisPs!.id;
  await createTestUserRow({ id: USER_ID, email: `${USER_ID}@test.local`, name: 'Suggested SKS User' });
});

beforeEach(async () => {
  await db.delete(dosenYearTable);
  await db.delete(dosenTable);
  await db.delete(lkpsPeriodTable);
  const [dosen] = await db.insert(dosenTable).values({ prodiId, nidn: '0401019040', nama: 'Dr. Suggested' }).returning({ id: dosenTable.id });
  dosenId = dosen!.id;
  getSessionUser.mockResolvedValue(actor(['dtpr']));
});

afterAll(async () => {
  await db.delete(dosenYearTable);
  await db.delete(dosenTable);
  await clearEntryTables();
});

describe('getSuggestedSksManajemenQuery', () => {
  it('returns null when there is no active period', async () => {
    expect(await getSuggestedSksManajemenQuery(dosenId)).toBeNull();
  });

  it('returns the Jabatan Struktural default once a period is open', async () => {
    await db.insert(lkpsPeriodTable).values({ prodiId, tsYearId, status: 'open', createdBy: USER_ID });
    await db.insert(dosenYearTable).values({ dosenId, academicYearId: tsYearId, jabatanStrukturalId: sekretarisPsId });

    expect(await getSuggestedSksManajemenQuery(dosenId)).toBe(3);
  });

  it('returns 0 for a Dosen with no Jabatan Struktural that year', async () => {
    await db.insert(lkpsPeriodTable).values({ prodiId, tsYearId, status: 'open', createdBy: USER_ID });

    expect(await getSuggestedSksManajemenQuery(dosenId)).toBe(0);
  });

  it('turns away a reader with neither EWMP capability', async () => {
    getSessionUser.mockResolvedValue(actor([]));
    await db.insert(lkpsPeriodTable).values({ prodiId, tsYearId, status: 'open', createdBy: USER_ID });

    await expect(getSuggestedSksManajemenQuery(dosenId)).rejects.toThrow();
  });
});
