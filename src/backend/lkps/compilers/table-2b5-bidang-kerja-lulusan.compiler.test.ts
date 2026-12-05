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
import { lulusanTable } from '../../db/tables/lulusan.table';
import { prodiTable } from '../../db/tables/prodi.table';
import { resolvePeriodYears } from '../../features/period/lib/resolve-period-years';
import { compileTable2b5BidangKerjaLulusan } from './table-2b5-bidang-kerja-lulusan.compiler';

const db = getTestDb();
const USER_ID = 'lulusan-2b5-cmp';
let prodiId: string;
let period: ResolvedPeriod;
let veryOldYearId: string;

const HEADER = [
  [
    { label: 'Tahun Lulus', rowSpan: 2 },
    { label: 'Jumlah Lulusan', rowSpan: 2 },
    { label: 'Jumlah Lulusan yang Terlacak', rowSpan: 2 },
    { label: 'Profesi Kerja Bidang Infokom', rowSpan: 2 },
    { label: 'Profesi Kerja Bidang NON Infokom', rowSpan: 2 },
    { label: 'Lingkup Tempat Kerja', colSpan: 3 },
  ],
  [{ label: 'Multinasional/Internasional' }, { label: 'Nasional' }, { label: 'Wirausaha' }],
];

const ROW_A = { jumlahLulusan: 50, jumlahTerlacak: 40, infokom: 20, nonInfokom: 15, multinasional: 10, nasional: 20, wirausaha: 5 };
const ROW_B = { jumlahLulusan: 60, jumlahTerlacak: 30, infokom: 10, nonInfokom: 10, multinasional: 5, nasional: 15, wirausaha: 2 };

function cellsOf(row: typeof ROW_A, label: string) {
  return [
    { v: label, kind: 'text', align: 'left' },
    { v: row.jumlahLulusan, kind: 'int', align: 'right' },
    { v: row.jumlahTerlacak, kind: 'int', align: 'right' },
    { v: row.infokom, kind: 'int', align: 'right' },
    { v: row.nonInfokom, kind: 'int', align: 'right' },
    { v: row.multinasional, kind: 'int', align: 'right' },
    { v: row.nasional, kind: 'int', align: 'right' },
    { v: row.wirausaha, kind: 'int', align: 'right' },
  ];
}

const DASH_CELLS = (label: string) => [{ v: label, kind: 'text', align: 'left' }, ...Array.from({ length: 7 }, () => ({ v: null, kind: 'int', align: 'right' }))];

beforeAll(async () => {
  await seedOrganisation(db);
  await seedAcademicYears(db);
  const [prodi] = await db.select({ id: prodiTable.id }).from(prodiTable).limit(1);
  prodiId = prodi!.id;
  await createTestUserRow({ id: USER_ID, email: `${USER_ID}@test.local`, name: 'Lulusan 2B5 Compiler' });

  const years = await db.select({ id: academicYearTable.id, startYear: academicYearTable.startYear }).from(academicYearTable).orderBy(academicYearTable.startYear);
  veryOldYearId = years[0]!.id;

  // Not the earliest year: `resolvePeriodYears` needs TS-1, TS-2 and TS-3 behind the anchor.
  const [tsYear] = await db.select().from(academicYearTable).where(eq(academicYearTable.startYear, 2025)).limit(1);
  await clearEntryTables();
  const [periodRow] = await db.insert(lkpsPeriodTable).values({ prodiId, tsYearId: tsYear!.id, status: 'open', createdBy: USER_ID }).returning();
  period = await resolvePeriodYears(db, periodRow!);
});

beforeEach(async () => {
  await db.delete(lulusanTable);
});

afterAll(async () => {
  await db.delete(lulusanTable);
  await clearEntryTables();
});

describe('compileTable2b5BidangKerjaLulusan', () => {
  it('renders three rows TS-2..TS, dashes for a year with no verified/submitted row, and sums every column in the footer', async () => {
    await db.insert(lulusanTable).values([
      { prodiId, academicYearId: period.ts2.id, status: 'verified', ...ROW_A },
      { prodiId, academicYearId: period.ts.id, status: 'verified', ...ROW_B },
    ]);
    const [ts2Row] = await db.select({ id: lulusanTable.id }).from(lulusanTable).where(eq(lulusanTable.academicYearId, period.ts2.id));
    const [tsRow] = await db.select({ id: lulusanTable.id }).from(lulusanTable).where(eq(lulusanTable.academicYearId, period.ts.id));

    const model = await compileTable2b5BidangKerjaLulusan(db, { prodiId, period, mode: 'export' });

    expect(model).toEqual({
      code: '2.B.5',
      title: 'Tabel 2.B.5 Kesesuaian Bidang Kerja Lulusan',
      header: HEADER,
      columnCount: 8,
      rows: [
        { variant: 'data', entry: { entityType: 'lulusan', id: ts2Row!.id, status: 'verified' }, cells: cellsOf(ROW_A, 'TS-2') },
        { variant: 'data', cells: DASH_CELLS('TS-1') },
        { variant: 'data', entry: { entityType: 'lulusan', id: tsRow!.id, status: 'verified' }, cells: cellsOf(ROW_B, 'TS') },
      ],
      footer: [
        {
          label: 'Jumlah',
          labelColSpan: 1,
          cells: [
            { v: 110, kind: 'int', align: 'right', bold: true },
            { v: 70, kind: 'int', align: 'right', bold: true },
            { v: 30, kind: 'int', align: 'right', bold: true },
            { v: 25, kind: 'int', align: 'right', bold: true },
            { v: 15, kind: 'int', align: 'right', bold: true },
            { v: 35, kind: 'int', align: 'right', bold: true },
            { v: 7, kind: 'int', align: 'right', bold: true },
          ],
        },
      ],
      notes: [],
    });
  });

  it('excludes a submitted row in export mode, includes it in preview mode, and never counts it in the footer', async () => {
    const [submitted] = await db.insert(lulusanTable).values({ prodiId, academicYearId: period.ts.id, status: 'submitted', ...ROW_B }).returning({ id: lulusanTable.id });

    const exported = await compileTable2b5BidangKerjaLulusan(db, { prodiId, period, mode: 'export' });
    expect(exported.rows[2]).toEqual({ variant: 'data', cells: DASH_CELLS('TS') });
    expect(exported.footer[0]!.cells.every((cell) => cell.v === null)).toBe(true);

    const previewed = await compileTable2b5BidangKerjaLulusan(db, { prodiId, period, mode: 'preview' });
    expect(previewed.rows[2]).toEqual({ variant: 'data', entry: { entityType: 'lulusan', id: submitted!.id, status: 'submitted' }, cells: cellsOf(ROW_B, 'TS') });
    expect(previewed.footer[0]!.cells.every((cell) => cell.v === null)).toBe(true);
  });

  it('never shows a draft row in either mode', async () => {
    await db.insert(lulusanTable).values({ prodiId, academicYearId: period.ts1.id, status: 'draft', ...ROW_A });

    const preview = await compileTable2b5BidangKerjaLulusan(db, { prodiId, period, mode: 'preview' });
    expect(preview.rows[1]).toEqual({ variant: 'data', cells: DASH_CELLS('TS-1') });
  });

  it('ignores a row from a year outside TS-2..TS', async () => {
    await db.insert(lulusanTable).values({ prodiId, academicYearId: veryOldYearId, status: 'verified', ...ROW_A });

    const model = await compileTable2b5BidangKerjaLulusan(db, { prodiId, period, mode: 'export' });
    expect(model.rows).toEqual([{ variant: 'data', cells: DASH_CELLS('TS-2') }, { variant: 'data', cells: DASH_CELLS('TS-1') }, { variant: 'data', cells: DASH_CELLS('TS') }]);
    expect(model.footer[0]!.cells.every((cell) => cell.v === null)).toBe(true);
  });
});
