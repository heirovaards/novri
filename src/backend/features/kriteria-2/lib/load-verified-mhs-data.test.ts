import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { getTestDb } from '../../../../../tests/helpers/get-test-db';
import { clearEntryTables } from '../../../../../tests/helpers/clear-entry-tables';
import { seedAcademicYears } from '../../../db/seed/seed-academic-years';
import { seedOrganisation } from '../../../db/seed/seed-organisation';
import { academicYearTable } from '../../../db/tables/academic-year.table';
import { mhsDataTable } from '../../../db/tables/mhs-data.table';
import { prodiTable } from '../../../db/tables/prodi.table';
import { loadVerifiedMhsData } from './load-verified-mhs-data';

const db = getTestDb();
let prodiId: string;
let verifiedYearId: string;
let draftYearId: string;
let missingYearId: string;

const baseRow = {
  dayaTampung: 100,
  pendaftar: 50,
  pendaftarAfirmasi: 5,
  pendaftarKk: 2,
  baruRegDiterima: 20,
  baruRegAfirmasi: 3,
  baruRegKk: 1,
  baruRplDiterima: 2,
  baruRplAfirmasi: 0,
  baruRplKk: 0,
  aktifRegDiterima: 40,
  aktifRegAfirmasi: 3,
  aktifRegKk: 2,
  aktifRplDiterima: 5,
  aktifRplAfirmasi: 0,
  aktifRplKk: 0,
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
  await db.delete(mhsDataTable);
  await db.insert(mhsDataTable).values({ prodiId, academicYearId: verifiedYearId, status: 'verified', ...baseRow });
  await db.insert(mhsDataTable).values({ prodiId, academicYearId: draftYearId, status: 'draft', ...baseRow });
});

afterAll(async () => {
  await db.delete(mhsDataTable);
  await clearEntryTables();
});

describe('loadVerifiedMhsData', () => {
  it('returns the computed totals for a year with a verified entry', async () => {
    const result = await loadVerifiedMhsData(db, prodiId, [verifiedYearId]);
    expect(result[verifiedYearId]).toEqual({ pendaftar: 50, totalBaru: 26, totalAktif: 50 });
  });

  it('maps a year with only a draft entry to null, not the draft data', async () => {
    const result = await loadVerifiedMhsData(db, prodiId, [draftYearId]);
    expect(result[draftYearId]).toBeNull();
  });

  it('maps a year with no entry at all to null', async () => {
    const result = await loadVerifiedMhsData(db, prodiId, [missingYearId]);
    expect(result[missingYearId]).toBeNull();
  });

  it('returns an entry for every requested year, even when empty', async () => {
    const result = await loadVerifiedMhsData(db, prodiId, []);
    expect(result).toEqual({});
  });
});
