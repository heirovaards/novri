import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { ResolvedPeriod } from '@shared/types/period.type';
import { kemampuanLulusanOptions } from '@shared/constants/kemampuan-lulusan-options';
import { getTestDb } from '../../../../tests/helpers/get-test-db';
import { clearEntryTables } from '../../../../tests/helpers/clear-entry-tables';
import { createTestUserRow } from '../../../../tests/helpers/create-test-user-row';
import { seedAcademicYears } from '../../db/seed/seed-academic-years';
import { seedOrganisation } from '../../db/seed/seed-organisation';
import { academicYearTable } from '../../db/tables/academic-year.table';
import { kepuasanItemTable } from '../../db/tables/kepuasan-item.table';
import { kepuasanSurveyTable } from '../../db/tables/kepuasan-survey.table';
import { lkpsPeriodTable } from '../../db/tables/lkps-period.table';
import { lulusanTable } from '../../db/tables/lulusan.table';
import { mhsDataTable } from '../../db/tables/mhs-data.table';
import { prodiTable } from '../../db/tables/prodi.table';
import { resolvePeriodYears } from '../../features/period/lib/resolve-period-years';
import { compileTable2b6KepuasanPengguna } from './table-2b6-kepuasan-pengguna.compiler';

const db = getTestDb();
const USER_ID = 'kepuasan-cmp';
let prodiId: string;
let period: ResolvedPeriod;

const HEADER = [
  [
    { label: 'No.', rowSpan: 2 },
    { label: 'Jenis Kemampuan', rowSpan: 2 },
    { label: 'Tingkat Kepuasan Pengguna (%)', colSpan: 4 },
    { label: 'Rencana Tindak Lanjut oleh UPPS/PS', rowSpan: 2 },
  ],
  [{ label: 'Sangat Baik' }, { label: 'Baik' }, { label: 'Cukup' }, { label: 'Kurang' }],
];

function dashRow(index: number): unknown {
  return {
    variant: 'data',
    cells: [
      { v: index + 1, kind: 'int', align: 'center' },
      { v: kemampuanLulusanOptions[index], kind: 'text', align: 'left' },
      { v: null, kind: 'percent', align: 'right' },
      { v: null, kind: 'percent', align: 'right' },
      { v: null, kind: 'percent', align: 'right' },
      { v: null, kind: 'percent', align: 'right' },
      { v: null, kind: 'text', align: 'left' },
    ],
  };
}

async function clearScopedRows(): Promise<void> {
  await db.delete(kepuasanItemTable);
  await db.delete(kepuasanSurveyTable);
  await db.delete(lulusanTable);
  await db.delete(mhsDataTable);
  await clearEntryTables();
}

beforeAll(async () => {
  await seedOrganisation(db);
  await seedAcademicYears(db);
  const [prodi] = await db.select({ id: prodiTable.id }).from(prodiTable).limit(1);
  prodiId = prodi!.id;
  await createTestUserRow({ id: USER_ID, email: `${USER_ID}@test.local`, name: 'Kepuasan Compiler' });

  // Not the earliest year: `resolvePeriodYears` needs TS-1 and TS-2 behind the anchor.
  const [tsYear] = await db.select().from(academicYearTable).where(eq(academicYearTable.startYear, 2025)).limit(1);
  await clearEntryTables();
  const [periodRow] = await db.insert(lkpsPeriodTable).values({ prodiId, tsYearId: tsYear!.id, status: 'open', createdBy: USER_ID }).returning();
  period = await resolvePeriodYears(db, periodRow!);
});

beforeEach(async () => {
  await db.delete(kepuasanItemTable);
  await db.delete(kepuasanSurveyTable);
  await db.delete(lulusanTable);
  await db.delete(mhsDataTable);
});

afterAll(clearScopedRows);

describe('compileTable2b6KepuasanPengguna', () => {
  it('shows all seven rows as dashes and every footer as "—" when nothing exists yet', async () => {
    const model = await compileTable2b6KepuasanPengguna(db, { prodiId, period, mode: 'export' });

    expect(model).toEqual({
      code: '2.B.6',
      title: 'Tabel 2.B.6 Kepuasan Pengguna Lulusan',
      header: HEADER,
      columnCount: 7,
      rows: kemampuanLulusanOptions.map((_, index) => dashRow(index)),
      footer: [
        { label: 'Jumlah', labelColSpan: 2, cells: [{ v: null, kind: 'percent', align: 'right', bold: true }, { v: null, kind: 'percent', align: 'right', bold: true }, { v: null, kind: 'percent', align: 'right', bold: true }, { v: null, kind: 'percent', align: 'right', bold: true }, { v: null, kind: 'text', align: 'left' }] },
        { label: 'Jumlah alumni/lulusan dalam 3 tahun terakhir', labelColSpan: 6, cells: [{ v: null, kind: 'int', align: 'right', bold: true }] },
        { label: 'Jumlah pengguna lulusan sebagai responden', labelColSpan: 6, cells: [{ v: null, kind: 'int', align: 'right', bold: true }] },
        { label: 'Jumlah mahasiswa aktif pada tahun TS', labelColSpan: 6, cells: [{ v: null, kind: 'int', align: 'right', bold: true }] },
      ],
      notes: [],
    });
  });

  it('compiles a verified survey\'s seven rows in fixed order and sums the four percentage footers, with the cross-table footers from other verified tables', async () => {
    const [survey] = await db
      .insert(kepuasanSurveyTable)
      .values({ prodiId, academicYearId: period.ts.id, jumlahResponden: 25, status: 'verified' })
      .returning({ id: kepuasanSurveyTable.id });

    await db.insert(kepuasanItemTable).values(
      kemampuanLulusanOptions.map((kemampuan, index) => ({
        surveyId: survey!.id,
        kemampuan,
        pctSangatBaik: String(40 + index),
        pctBaik: String(30 - index),
        pctCukup: '20.00',
        pctKurang: '10.00',
        rencanaTindakLanjut: `Catatan ${index}`,
      })),
    );

    await db.insert(lulusanTable).values([
      { prodiId, academicYearId: period.ts2.id, jumlahLulusan: 50, status: 'verified' },
      { prodiId, academicYearId: period.ts1.id, jumlahLulusan: 60, status: 'verified' },
      { prodiId, academicYearId: period.ts.id, jumlahLulusan: 70, status: 'submitted' }, // not verified: excluded
    ]);

    await db.insert(mhsDataTable).values({
      prodiId,
      academicYearId: period.ts.id,
      aktifRegDiterima: 100,
      aktifRegAfirmasi: 5,
      aktifRegKk: 1,
      aktifRplDiterima: 2,
      aktifRplAfirmasi: 0,
      aktifRplKk: 0,
      status: 'verified',
    });

    const model = await compileTable2b6KepuasanPengguna(db, { prodiId, period, mode: 'export' });

    expect(model.rows).toHaveLength(7);
    expect(model.rows[0]).toMatchObject({
      variant: 'data',
      entry: { entityType: 'kepuasan_survey', id: survey!.id, status: 'verified' },
      cells: [
        { v: 1, kind: 'int', align: 'center' },
        { v: kemampuanLulusanOptions[0], kind: 'text', align: 'left' },
        { v: 40, kind: 'percent', align: 'right' },
        { v: 30, kind: 'percent', align: 'right' },
        { v: 20, kind: 'percent', align: 'right' },
        { v: 10, kind: 'percent', align: 'right' },
        { v: 'Catatan 0', kind: 'text', align: 'left' },
      ],
    });

    const jumlahSangatBaik = kemampuanLulusanOptions.reduce((total, _, index) => total + (40 + index), 0);
    const jumlahBaik = kemampuanLulusanOptions.reduce((total, _, index) => total + (30 - index), 0);
    expect(model.footer).toEqual([
      {
        label: 'Jumlah',
        labelColSpan: 2,
        cells: [
          { v: jumlahSangatBaik, kind: 'percent', align: 'right', bold: true },
          { v: jumlahBaik, kind: 'percent', align: 'right', bold: true },
          { v: 20 * 7, kind: 'percent', align: 'right', bold: true },
          { v: 10 * 7, kind: 'percent', align: 'right', bold: true },
          { v: null, kind: 'text', align: 'left' },
        ],
      },
      { label: 'Jumlah alumni/lulusan dalam 3 tahun terakhir', labelColSpan: 6, cells: [{ v: 110, kind: 'int', align: 'right', bold: true }] },
      { label: 'Jumlah pengguna lulusan sebagai responden', labelColSpan: 6, cells: [{ v: 25, kind: 'int', align: 'right', bold: true }] },
      { label: 'Jumlah mahasiswa aktif pada tahun TS', labelColSpan: 6, cells: [{ v: 108, kind: 'int', align: 'right', bold: true }] },
    ]);
  });

  it('excludes a submitted survey in export mode but includes it in preview mode, and never counts it in the "Jumlah" footer', async () => {
    const [survey] = await db
      .insert(kepuasanSurveyTable)
      .values({ prodiId, academicYearId: period.ts.id, jumlahResponden: 25, status: 'submitted' })
      .returning({ id: kepuasanSurveyTable.id });
    await db.insert(kepuasanItemTable).values({ surveyId: survey!.id, kemampuan: kemampuanLulusanOptions[0], pctSangatBaik: '40.00', pctBaik: '30.00', pctCukup: '20.00', pctKurang: '10.00' });

    const exported = await compileTable2b6KepuasanPengguna(db, { prodiId, period, mode: 'export' });
    expect(exported.rows.every((row) => !('entry' in row))).toBe(true);
    expect(exported.footer[0]!.cells.every((cell) => cell.v === null)).toBe(true);
    expect(exported.footer[2]!.cells[0]).toMatchObject({ v: null });

    const previewed = await compileTable2b6KepuasanPengguna(db, { prodiId, period, mode: 'preview' });
    expect(previewed.rows[0]).toMatchObject({ entry: { entityType: 'kepuasan_survey', id: survey!.id, status: 'submitted' } });
    expect(previewed.footer[0]!.cells.every((cell) => cell.v === null)).toBe(true);
  });

  it('never shows a draft survey in either mode', async () => {
    await db.insert(kepuasanSurveyTable).values({ prodiId, academicYearId: period.ts.id, status: 'draft' });

    const model = await compileTable2b6KepuasanPengguna(db, { prodiId, period, mode: 'preview' });
    expect(model.rows.every((row) => !('entry' in row))).toBe(true);
  });

  it('ignores a survey from a different academic year', async () => {
    await db.insert(kepuasanSurveyTable).values({ prodiId, academicYearId: period.ts1.id, jumlahResponden: 5, status: 'verified' });

    const model = await compileTable2b6KepuasanPengguna(db, { prodiId, period, mode: 'export' });
    expect(model.rows.every((row) => !('entry' in row))).toBe(true);
  });
});
