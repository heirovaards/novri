import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { ResolvedPeriod } from '@shared/types/period.type';
import { getTestDb } from '../../../../tests/helpers/get-test-db';
import { clearEntryTables } from '../../../../tests/helpers/clear-entry-tables';
import { createTestUserRow } from '../../../../tests/helpers/create-test-user-row';
import { seedAcademicYears } from '../../db/seed/seed-academic-years';
import { seedOrganisation } from '../../db/seed/seed-organisation';
import { academicYearTable } from '../../db/tables/academic-year.table';
import { lkpsPeriodTable } from '../../db/tables/lkps-period.table';
import { mhsDataTable } from '../../db/tables/mhs-data.table';
import { prodiTable } from '../../db/tables/prodi.table';
import { resolvePeriodYears } from '../../features/period/lib/resolve-period-years';
import { compileTable2a1DataMahasiswa } from './table-2a1-data-mahasiswa.compiler';

const db = getTestDb();
const USER_ID = 'mhs-data-cmp';
let prodiId: string;
let period: ResolvedPeriod;
let veryOldYearId: string;

const HEADER = [
  [
    { label: 'TS', rowSpan: 3 },
    { label: 'Daya Tampung', rowSpan: 3 },
    { label: 'Jumlah Calon Mahasiswa', colSpan: 3 },
    { label: 'Jumlah Mahasiswa Baru', colSpan: 6 },
    { label: 'Jumlah Mahasiswa Aktif', colSpan: 6 },
  ],
  [
    { label: 'Pendaftar', rowSpan: 2 },
    { label: 'Pendaftar Afirmasi', rowSpan: 2 },
    { label: 'Pendaftar Kebutuhan Khusus', rowSpan: 2 },
    { label: 'Reguler', colSpan: 3 },
    { label: 'RPL', colSpan: 3 },
    { label: 'Reguler', colSpan: 3 },
    { label: 'RPL', colSpan: 3 },
  ],
  [
    { label: 'Diterima' },
    { label: 'Afirmasi' },
    { label: 'Kebutuhan Khusus' },
    { label: 'Diterima' },
    { label: 'Afirmasi' },
    { label: 'Kebutuhan Khusus' },
    { label: 'Diterima' },
    { label: 'Afirmasi' },
    { label: 'Kebutuhan Khusus' },
    { label: 'Diterima' },
    { label: 'Afirmasi' },
    { label: 'Kebutuhan Khusus' },
  ],
];

const NOTES = [
  '1. Mahasiswa (baru/aktif) transfer adalah mahasiswa pindahan/alih jenjang dari PS dalam institusi sendiri atau institusi lain. Mahasiswa tersebut tidak mengikuti program PS mulai dari awal, karena ada sejumlah SKS yang diakui, yang diperoleh dari PS asal.',
  '2. RPL (Rekognisi Pembelajaran Lampau) yang dimaksud adalah RPL tipe A-1 berupa rekognisi dari pendidikan formal, misalnya untuk mahasiswa yang pindah program studi.',
];

const ROW_A = { dayaTampung: 100, pendaftar: 90, pendaftarAfirmasi: 5, pendaftarKk: 1, baruRegDiterima: 60, baruRegAfirmasi: 4, baruRegKk: 1, baruRplDiterima: 2, baruRplAfirmasi: 0, baruRplKk: 0, aktifRegDiterima: 200, aktifRegAfirmasi: 10, aktifRegKk: 2, aktifRplDiterima: 5, aktifRplAfirmasi: 0, aktifRplKk: 0 };
const ROW_B = { dayaTampung: 120, pendaftar: 100, pendaftarAfirmasi: 6, pendaftarKk: 2, baruRegDiterima: 70, baruRegAfirmasi: 5, baruRegKk: 2, baruRplDiterima: 3, baruRplAfirmasi: 1, baruRplKk: 0, aktifRegDiterima: 210, aktifRegAfirmasi: 12, aktifRegKk: 3, aktifRplDiterima: 6, aktifRplAfirmasi: 1, aktifRplKk: 0 };

function cellsOf(row: typeof ROW_A, label: string) {
  return [
    { v: label, kind: 'text', align: 'left' },
    { v: row.dayaTampung, kind: 'int', align: 'right' },
    { v: row.pendaftar, kind: 'int', align: 'right' },
    { v: row.pendaftarAfirmasi, kind: 'int', align: 'right' },
    { v: row.pendaftarKk, kind: 'int', align: 'right' },
    { v: row.baruRegDiterima, kind: 'int', align: 'right' },
    { v: row.baruRegAfirmasi, kind: 'int', align: 'right' },
    { v: row.baruRegKk, kind: 'int', align: 'right' },
    { v: row.baruRplDiterima, kind: 'int', align: 'right' },
    { v: row.baruRplAfirmasi, kind: 'int', align: 'right' },
    { v: row.baruRplKk, kind: 'int', align: 'right' },
    { v: row.aktifRegDiterima, kind: 'int', align: 'right' },
    { v: row.aktifRegAfirmasi, kind: 'int', align: 'right' },
    { v: row.aktifRegKk, kind: 'int', align: 'right' },
    { v: row.aktifRplDiterima, kind: 'int', align: 'right' },
    { v: row.aktifRplAfirmasi, kind: 'int', align: 'right' },
    { v: row.aktifRplKk, kind: 'int', align: 'right' },
  ];
}

const DASH_CELLS = (label: string) => [{ v: label, kind: 'text', align: 'left' }, ...Array.from({ length: 16 }, () => ({ v: null, kind: 'int', align: 'right' }))];

beforeAll(async () => {
  await seedOrganisation(db);
  await seedAcademicYears(db);
  const [prodi] = await db.select({ id: prodiTable.id }).from(prodiTable).limit(1);
  prodiId = prodi!.id;
  await createTestUserRow({ id: USER_ID, email: `${USER_ID}@test.local`, name: 'Mhs Data Compiler' });

  const years = await db.select({ id: academicYearTable.id, startYear: academicYearTable.startYear }).from(academicYearTable).orderBy(academicYearTable.startYear);
  veryOldYearId = years[0]!.id;

  // Not the earliest year: `resolvePeriodYears` needs TS-1, TS-2 and TS-3 behind the anchor.
  const [tsYear] = await db.select().from(academicYearTable).where(eq(academicYearTable.startYear, 2025)).limit(1);
  await clearEntryTables();
  const [periodRow] = await db.insert(lkpsPeriodTable).values({ prodiId, tsYearId: tsYear!.id, status: 'open', createdBy: USER_ID }).returning();
  period = await resolvePeriodYears(db, periodRow!);
});

beforeEach(async () => {
  await db.delete(mhsDataTable);
});

afterAll(async () => {
  await db.delete(mhsDataTable);
  await clearEntryTables();
});

describe('compileTable2a1DataMahasiswa', () => {
  it('renders four rows TS-3..TS, dashes for a year with no verified/submitted row, and sums every column in the footer', async () => {
    await db.insert(mhsDataTable).values([
      { prodiId, academicYearId: period.ts3.id, status: 'verified', ...ROW_A },
      { prodiId, academicYearId: period.ts.id, status: 'verified', ...ROW_B },
    ]);
    const [ts3Row] = await db.select({ id: mhsDataTable.id }).from(mhsDataTable).where(eq(mhsDataTable.academicYearId, period.ts3.id));
    const [tsRow] = await db.select({ id: mhsDataTable.id }).from(mhsDataTable).where(eq(mhsDataTable.academicYearId, period.ts.id));

    const model = await compileTable2a1DataMahasiswa(db, { prodiId, period, mode: 'export' });

    expect(model).toEqual({
      code: '2.A.1',
      title: 'Tabel 2.A.1 Data Mahasiswa',
      header: HEADER,
      columnCount: 17,
      rows: [
        { variant: 'data', entry: { entityType: 'mhs_data', id: ts3Row!.id, status: 'verified' }, cells: cellsOf(ROW_A, 'TS-3') },
        { variant: 'data', cells: DASH_CELLS('TS-2') },
        { variant: 'data', cells: DASH_CELLS('TS-1') },
        { variant: 'data', entry: { entityType: 'mhs_data', id: tsRow!.id, status: 'verified' }, cells: cellsOf(ROW_B, 'TS') },
      ],
      footer: [
        {
          label: 'Jumlah',
          labelColSpan: 1,
          cells: [
            { v: 220, kind: 'int', align: 'right', bold: true },
            { v: 190, kind: 'int', align: 'right', bold: true },
            { v: 11, kind: 'int', align: 'right', bold: true },
            { v: 3, kind: 'int', align: 'right', bold: true },
            { v: 130, kind: 'int', align: 'right', bold: true },
            { v: 9, kind: 'int', align: 'right', bold: true },
            { v: 3, kind: 'int', align: 'right', bold: true },
            { v: 5, kind: 'int', align: 'right', bold: true },
            { v: 1, kind: 'int', align: 'right', bold: true },
            { v: 0, kind: 'int', align: 'right', bold: true },
            { v: 410, kind: 'int', align: 'right', bold: true },
            { v: 22, kind: 'int', align: 'right', bold: true },
            { v: 5, kind: 'int', align: 'right', bold: true },
            { v: 11, kind: 'int', align: 'right', bold: true },
            { v: 1, kind: 'int', align: 'right', bold: true },
            { v: 0, kind: 'int', align: 'right', bold: true },
          ],
        },
      ],
      notes: NOTES,
    });
  });

  it('excludes a submitted row in export mode, includes it in preview mode, and never counts it in the footer', async () => {
    const [submitted] = await db.insert(mhsDataTable).values({ prodiId, academicYearId: period.ts.id, status: 'submitted', ...ROW_B }).returning({ id: mhsDataTable.id });

    const exported = await compileTable2a1DataMahasiswa(db, { prodiId, period, mode: 'export' });
    expect(exported.rows[3]).toEqual({ variant: 'data', cells: DASH_CELLS('TS') });
    expect(exported.footer[0]!.cells.every((cell) => cell.v === null)).toBe(true);

    const previewed = await compileTable2a1DataMahasiswa(db, { prodiId, period, mode: 'preview' });
    expect(previewed.rows[3]).toEqual({ variant: 'data', entry: { entityType: 'mhs_data', id: submitted!.id, status: 'submitted' }, cells: cellsOf(ROW_B, 'TS') });
    expect(previewed.footer[0]!.cells.every((cell) => cell.v === null)).toBe(true);
  });

  it('never shows a draft row in either mode', async () => {
    await db.insert(mhsDataTable).values({ prodiId, academicYearId: period.ts1.id, status: 'draft', ...ROW_A });

    const preview = await compileTable2a1DataMahasiswa(db, { prodiId, period, mode: 'preview' });
    expect(preview.rows[2]).toEqual({ variant: 'data', cells: DASH_CELLS('TS-1') });
  });

  it('ignores a row from a year outside TS-3..TS', async () => {
    await db.insert(mhsDataTable).values({ prodiId, academicYearId: veryOldYearId, status: 'verified', ...ROW_A });

    const model = await compileTable2a1DataMahasiswa(db, { prodiId, period, mode: 'export' });
    expect(model.rows).toEqual([{ variant: 'data', cells: DASH_CELLS('TS-3') }, { variant: 'data', cells: DASH_CELLS('TS-2') }, { variant: 'data', cells: DASH_CELLS('TS-1') }, { variant: 'data', cells: DASH_CELLS('TS') }]);
    expect(model.footer[0]!.cells.every((cell) => cell.v === null)).toBe(true);
  });
});
