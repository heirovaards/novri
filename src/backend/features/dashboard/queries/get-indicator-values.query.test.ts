import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type { SessionUser } from '@shared/types/session-user.type';
import { getTestDb } from '../../../../../tests/helpers/get-test-db';
import { clearEntryTables } from '../../../../../tests/helpers/clear-entry-tables';
import { createTestUserRow } from '../../../../../tests/helpers/create-test-user-row';
import { seedOrganisation } from '../../../db/seed/seed-organisation';
import { seedAcademicYears } from '../../../db/seed/seed-academic-years';
import { academicYearTable } from '../../../db/tables/academic-year.table';
import { lkpsPeriodTable } from '../../../db/tables/lkps-period.table';
import { prodiTable } from '../../../db/tables/prodi.table';

const { getSessionUser } = vi.hoisted(() => ({ getSessionUser: vi.fn() }));
vi.mock('../../../auth/get-session-user', () => ({ getSessionUser }));

const { getIndicatorValuesQuery } = await import('./get-indicator-values.query');

const db = getTestDb();
let prodiId: string;
let tsYearId: string;

function actor(id: string, roles: SessionUser['roles']): SessionUser {
  return { id, name: `User ${id}`, email: `${id}@test.local`, roles, prodiId, dosenId: null, mustChangePassword: false };
}

beforeAll(async () => {
  await seedOrganisation(db);
  await seedAcademicYears(db);
  const [prodi] = await db.select({ id: prodiTable.id }).from(prodiTable).limit(1);
  prodiId = prodi!.id;
  await createTestUserRow({ id: 'kaprodi-ivq', email: 'kaprodi-ivq@test.local', name: 'Kaprodi IVQ' });
  await createTestUserRow({ id: 'dosen-ivq', email: 'dosen-ivq@test.local', name: 'Dosen IVQ' });

  const [tsYear] = await db.select().from(academicYearTable).where(eq(academicYearTable.startYear, 2025)).limit(1);
  tsYearId = tsYear!.id;
});

beforeEach(async () => {
  await clearEntryTables();
  getSessionUser.mockResolvedValue(actor('kaprodi-ivq', ['kaprodi']));
});

afterAll(clearEntryTables);

describe('getIndicatorValuesQuery', () => {
  it('returns null with no active period', async () => {
    expect(await getIndicatorValuesQuery()).toBeNull();
  });

  it('returns all ten indicators once a period exists', async () => {
    await db.insert(lkpsPeriodTable).values({ prodiId, tsYearId, status: 'open', createdBy: 'kaprodi-ivq' });

    const values = await getIndicatorValuesQuery();

    expect(values).toHaveLength(10);
  });

  it('allows dosen and turns a caller with no roles away', async () => {
    getSessionUser.mockResolvedValue(actor('dosen-ivq', ['dosen']));
    expect(await getIndicatorValuesQuery()).toBeNull();

    getSessionUser.mockResolvedValue(actor('dosen-ivq', []));
    await expect(getIndicatorValuesQuery()).rejects.toThrow();
  });
});
