import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { getTestDb } from '../../../../../tests/helpers/get-test-db';
import { clearEntryTables } from '../../../../../tests/helpers/clear-entry-tables';
import { seedAcademicYears } from '../../../db/seed/seed-academic-years';
import { seedOrganisation } from '../../../db/seed/seed-organisation';
import { academicYearTable } from '../../../db/tables/academic-year.table';
import { mhsDataTable } from '../../../db/tables/mhs-data.table';
import { prodiTable } from '../../../db/tables/prodi.table';
import { resolveJumlahMahasiswaTs } from './resolve-jumlah-mahasiswa-ts';

const db = getTestDb();
let prodiId: string;
let tsYearId: string;

beforeAll(async () => {
  await seedOrganisation(db);
  await seedAcademicYears(db);
  const [prodi] = await db.select({ id: prodiTable.id }).from(prodiTable).limit(1);
  prodiId = prodi!.id;
  const [tsYear] = await db.select({ id: academicYearTable.id }).from(academicYearTable).orderBy(academicYearTable.label).limit(1);
  tsYearId = tsYear!.id;
});

beforeEach(async () => {
  await db.delete(mhsDataTable);
});

afterAll(async () => {
  await db.delete(mhsDataTable);
  await clearEntryTables();
});

describe('resolveJumlahMahasiswaTs', () => {
  it('returns Total Mahasiswa Aktif from the verified 2.A.1 row of TS', async () => {
    await db.insert(mhsDataTable).values({
      prodiId,
      academicYearId: tsYearId,
      status: 'verified',
      dayaTampung: 100,
      pendaftar: 50,
      pendaftarAfirmasi: 0,
      pendaftarKk: 0,
      baruRegDiterima: 0,
      baruRegAfirmasi: 0,
      baruRegKk: 0,
      baruRplDiterima: 0,
      baruRplAfirmasi: 0,
      baruRplKk: 0,
      aktifRegDiterima: 40,
      aktifRegAfirmasi: 3,
      aktifRegKk: 2,
      aktifRplDiterima: 5,
      aktifRplAfirmasi: 0,
      aktifRplKk: 0,
    });

    expect(await resolveJumlahMahasiswaTs(db, prodiId, tsYearId)).toBe(50);
  });

  it('returns null when TS has no verified 2.A.1 entry', async () => {
    expect(await resolveJumlahMahasiswaTs(db, prodiId, tsYearId)).toBeNull();
  });
});
