import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { getTestDb } from '../../../../../tests/helpers/get-test-db';
import { clearEntryTables } from '../../../../../tests/helpers/clear-entry-tables';
import { seedAcademicYears } from '../../../db/seed/seed-academic-years';
import { seedOrganisation } from '../../../db/seed/seed-organisation';
import { academicYearTable } from '../../../db/tables/academic-year.table';
import { lulusanTable } from '../../../db/tables/lulusan.table';
import { prodiTable } from '../../../db/tables/prodi.table';
import { loadVerifiedLulusan } from './load-verified-lulusan';

const db = getTestDb();
let prodiId: string;
let verifiedYearId: string;
let draftYearId: string;
let missingYearId: string;

const baseRow = {
  jumlahLulusan: 50,
  jumlahTerlacak: 40,
  rataTungguBulan: '3.50',
  infokom: 25,
  nonInfokom: 15,
  multinasional: 5,
  nasional: 30,
  wirausaha: 5,
};

beforeAll(async () => {
  await seedOrganisation(db);
  await seedAcademicYears(db);
  const [prodi] = await db.select({ id: prodiTable.id }).from(prodiTable).limit(1);
  prodiId = prodi!.id;
  const years = await db.select({ id: academicYearTable.id }).from(academicYearTable).orderBy(academicYearTable.label).limit(3);
  [verifiedYearId, draftYearId, missingYearId] = years.map((year) => year.id) as [string, string, string];
});

beforeEach(async () => {
  await db.delete(lulusanTable);
  await db.insert(lulusanTable).values({ prodiId, academicYearId: verifiedYearId, status: 'verified', ...baseRow });
  await db.insert(lulusanTable).values({ prodiId, academicYearId: draftYearId, status: 'draft', ...baseRow });
});

afterAll(async () => {
  await db.delete(lulusanTable);
  await clearEntryTables();
});

describe('loadVerifiedLulusan', () => {
  it('returns the row data for a year with a verified entry', async () => {
    const result = await loadVerifiedLulusan(db, prodiId, [verifiedYearId]);
    expect(result[verifiedYearId]).toEqual({ jumlahLulusan: 50, jumlahTerlacak: 40, rataTungguBulan: 3.5, infokom: 25, nonInfokom: 15, multinasional: 5, nasional: 30, wirausaha: 5 });
  });

  it('maps a year with only a draft entry to null, not the draft data', async () => {
    const result = await loadVerifiedLulusan(db, prodiId, [draftYearId]);
    expect(result[draftYearId]).toBeNull();
  });

  it('maps a year with no entry at all to null', async () => {
    const result = await loadVerifiedLulusan(db, prodiId, [missingYearId]);
    expect(result[missingYearId]).toBeNull();
  });

  it('returns an entry for every requested year, even when empty', async () => {
    const result = await loadVerifiedLulusan(db, prodiId, []);
    expect(result).toEqual({});
  });
});
