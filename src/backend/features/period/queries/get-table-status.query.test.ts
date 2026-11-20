import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { getTestDb } from '../../../../../tests/helpers/get-test-db';
import { clearEntryTables } from '../../../../../tests/helpers/clear-entry-tables';
import { createTestUserRow } from '../../../../../tests/helpers/create-test-user-row';
import { seedOrganisation } from '../../../db/seed/seed-organisation';
import { seedAcademicYears } from '../../../db/seed/seed-academic-years';
import { academicYearTable } from '../../../db/tables/academic-year.table';
import { lkpsPeriodTable } from '../../../db/tables/lkps-period.table';
import { periodTableFlagTable } from '../../../db/tables/period-table-flag.table';
import { pimpinanUnitTable } from '../../../db/tables/pimpinan-unit.table';
import { prodiTable } from '../../../db/tables/prodi.table';
import { getTableStatusQuery } from './get-table-status.query';

const db = getTestDb();
let prodiId: string;
let tsYearId: string;

beforeAll(async () => {
  await seedOrganisation(db);
  await seedAcademicYears(db);
  const [prodi] = await db.select({ id: prodiTable.id }).from(prodiTable).limit(1);
  prodiId = prodi!.id;
  const [tsYear] = await db.select().from(academicYearTable).where(eq(academicYearTable.startYear, 2025)).limit(1);
  tsYearId = tsYear!.id;
  await createTestUserRow({ id: 'table-status-user', email: 'table-status-user@test.local', name: 'Table Status User' });
});

beforeEach(async () => {
  await db.delete(periodTableFlagTable);
  await db.delete(pimpinanUnitTable);
  await clearEntryTables();
});

afterAll(async () => {
  await db.delete(periodTableFlagTable);
  await db.delete(pimpinanUnitTable);
  await clearEntryTables();
});

describe('getTableStatusQuery', () => {
  it('returns null when the prodi has no period at all', async () => {
    expect(await getTableStatusQuery('1.A.1')).toBeNull();
  });

  it('returns the table status, its Nihil flag and note', async () => {
    const [period] = await db.insert(lkpsPeriodTable).values({ prodiId, tsYearId, status: 'open', createdBy: 'table-status-user' }).returning();
    await db.insert(periodTableFlagTable).values({ periodId: period!.id, tableCode: '1.A.1', isNihil: true, note: 'Tidak ada data.' });

    expect(await getTableStatusQuery('1.A.1')).toEqual({ tableCode: '1.A.1', status: 'complete', isNihil: true, nihilNote: 'Tidak ada data.' });
  });

  it('answers for a locked period too, since its screens stay readable', async () => {
    await db.insert(lkpsPeriodTable).values({ prodiId, tsYearId, status: 'locked', lockedAt: new Date(), createdBy: 'table-status-user' });

    expect(await getTableStatusQuery('1.A.1')).toMatchObject({ status: 'not_started' });
  });

  it('accepts the slug form of a table code', async () => {
    await db.insert(lkpsPeriodTable).values({ prodiId, tsYearId, status: 'open', createdBy: 'table-status-user' });

    expect(await getTableStatusQuery('1a1')).toMatchObject({ tableCode: '1.A.1' });
  });
});
