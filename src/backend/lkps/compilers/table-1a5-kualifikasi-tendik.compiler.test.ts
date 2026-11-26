import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { ResolvedPeriod } from '@shared/types/period.type';
import { getTestDb } from '../../../../tests/helpers/get-test-db';
import { clearEntryTables } from '../../../../tests/helpers/clear-entry-tables';
import { createTestUserRow } from '../../../../tests/helpers/create-test-user-row';
import { seedAcademicYears } from '../../db/seed/seed-academic-years';
import { seedOrganisation } from '../../db/seed/seed-organisation';
import { seedReferenceLists } from '../../db/seed/seed-reference-lists';
import { academicYearTable } from '../../db/tables/academic-year.table';
import { lkpsPeriodTable } from '../../db/tables/lkps-period.table';
import { prodiTable } from '../../db/tables/prodi.table';
import { refOptionTable } from '../../db/tables/ref-option.table';
import { tendikKualifikasiTable } from '../../db/tables/tendik-kualifikasi.table';
import { resolvePeriodYears } from '../../features/period/lib/resolve-period-years';
import { compileTable1a5KualifikasiTendik } from './table-1a5-kualifikasi-tendik.compiler';

const db = getTestDb();
const USER_ID = 'tendik-cmp';
let prodiId: string;
let jenis: Map<string, string>;
let period: ResolvedPeriod;

const HEADER = [
  [
    { label: 'No.', rowSpan: 2 },
    { label: 'Jenis Tenaga Kependidikan', rowSpan: 2 },
    { label: 'Jumlah Tenaga Kependidikan dengan Pendidikan Terakhir', colSpan: 8 },
    { label: 'Unit Kerja', rowSpan: 2 },
  ],
  [{ label: 'S3' }, { label: 'S2' }, { label: 'S1' }, { label: 'D4' }, { label: 'D3' }, { label: 'D2' }, { label: 'D1' }, { label: 'SMA/SMK/MA' }],
];

const NOTES = ['*) Pustakawan adalah staf perpustakaan yang memiliki ijazah atau sertifikat kompetensi pada bidang ilmu perpustakaan.'];

function row(overrides: Partial<typeof tendikKualifikasiTable.$inferInsert>): typeof tendikKualifikasiTable.$inferInsert {
  return { prodiId, academicYearId: period.ts.id, jenisId: jenis.get('Pustakawan')!, nS3: 0, nS2: 0, nS1: 0, nD4: 0, nD3: 0, nD2: 0, nD1: 0, nSma: 0, unitKerja: 'Perpustakaan', ...overrides };
}

beforeAll(async () => {
  await seedOrganisation(db);
  await seedAcademicYears(db);
  await seedReferenceLists(db);
  const [prodi] = await db.select({ id: prodiTable.id }).from(prodiTable).limit(1);
  prodiId = prodi!.id;
  const options = await db.select({ id: refOptionTable.id, label: refOptionTable.label }).from(refOptionTable).where(eq(refOptionTable.type, 'jenis_tendik'));
  jenis = new Map(options.map((option) => [option.label, option.id]));
  await createTestUserRow({ id: USER_ID, email: `${USER_ID}@test.local`, name: 'Tendik Compiler' });

  // Not the earliest year: `resolvePeriodYears` needs TS-1, TS-2 and TS-3 behind the anchor.
  const [tsYear] = await db.select().from(academicYearTable).where(eq(academicYearTable.startYear, 2025)).limit(1);
  await clearEntryTables();
  const [periodRow] = await db.insert(lkpsPeriodTable).values({ prodiId, tsYearId: tsYear!.id, status: 'open', createdBy: USER_ID }).returning();
  period = await resolvePeriodYears(db, periodRow!);
});

beforeEach(async () => {
  await db.delete(tendikKualifikasiTable);
});

afterAll(async () => {
  await db.delete(tendikKualifikasiTable);
  await clearEntryTables();
});

describe('compileTable1a5KualifikasiTendik', () => {
  it('compiles verified rows in jenis_tendik sort order, prints "Pustakawan *)" and sums the Total footer', async () => {
    const inserted = await db
      .insert(tendikKualifikasiTable)
      .values([
        row({ jenisId: jenis.get('Administrasi'), nS1: 2, nSma: 3, unitKerja: 'Tata Usaha', status: 'verified' }),
        row({ jenisId: jenis.get('Pustakawan'), nS2: 1, nS1: 1, unitKerja: 'Perpustakaan', status: 'verified' }),
        row({ jenisId: jenis.get('Laboran/Teknisi'), nD3: 2, unitKerja: 'Laboratorium', status: 'verified' }),
      ])
      .returning({ id: tendikKualifikasiTable.id, jenisId: tendikKualifikasiTable.jenisId });
    const idOf = (jenisId: string | undefined) => inserted.find((record) => record.jenisId === jenisId)!.id;

    const model = await compileTable1a5KualifikasiTendik(db, { prodiId, period, mode: 'export' });

    expect(model).toEqual({
      code: '1.A.5',
      title: 'Tabel 1.A.5 Kualifikasi Tenaga Kependidikan',
      header: HEADER,
      columnCount: 11,
      rows: [
        {
          variant: 'data',
          entry: { entityType: 'tendik_kualifikasi', id: idOf(jenis.get('Pustakawan')), status: 'verified' },
          cells: [
            { v: 1, kind: 'int', align: 'center' },
            { v: 'Pustakawan *)', kind: 'text', align: 'left' },
            { v: 0, kind: 'int', align: 'right' },
            { v: 1, kind: 'int', align: 'right' },
            { v: 1, kind: 'int', align: 'right' },
            { v: 0, kind: 'int', align: 'right' },
            { v: 0, kind: 'int', align: 'right' },
            { v: 0, kind: 'int', align: 'right' },
            { v: 0, kind: 'int', align: 'right' },
            { v: 0, kind: 'int', align: 'right' },
            { v: 'Perpustakaan', kind: 'text', align: 'left' },
          ],
        },
        {
          variant: 'data',
          entry: { entityType: 'tendik_kualifikasi', id: idOf(jenis.get('Laboran/Teknisi')), status: 'verified' },
          cells: [
            { v: 2, kind: 'int', align: 'center' },
            { v: 'Laboran/Teknisi', kind: 'text', align: 'left' },
            { v: 0, kind: 'int', align: 'right' },
            { v: 0, kind: 'int', align: 'right' },
            { v: 0, kind: 'int', align: 'right' },
            { v: 0, kind: 'int', align: 'right' },
            { v: 2, kind: 'int', align: 'right' },
            { v: 0, kind: 'int', align: 'right' },
            { v: 0, kind: 'int', align: 'right' },
            { v: 0, kind: 'int', align: 'right' },
            { v: 'Laboratorium', kind: 'text', align: 'left' },
          ],
        },
        {
          variant: 'data',
          entry: { entityType: 'tendik_kualifikasi', id: idOf(jenis.get('Administrasi')), status: 'verified' },
          cells: [
            { v: 3, kind: 'int', align: 'center' },
            { v: 'Administrasi', kind: 'text', align: 'left' },
            { v: 0, kind: 'int', align: 'right' },
            { v: 0, kind: 'int', align: 'right' },
            { v: 2, kind: 'int', align: 'right' },
            { v: 0, kind: 'int', align: 'right' },
            { v: 0, kind: 'int', align: 'right' },
            { v: 0, kind: 'int', align: 'right' },
            { v: 0, kind: 'int', align: 'right' },
            { v: 3, kind: 'int', align: 'right' },
            { v: 'Tata Usaha', kind: 'text', align: 'left' },
          ],
        },
      ],
      footer: [
        {
          label: 'Total',
          labelColSpan: 2,
          cells: [
            { v: 0, kind: 'int', align: 'right', bold: true },
            { v: 1, kind: 'int', align: 'right', bold: true },
            { v: 3, kind: 'int', align: 'right', bold: true },
            { v: 0, kind: 'int', align: 'right', bold: true },
            { v: 2, kind: 'int', align: 'right', bold: true },
            { v: 0, kind: 'int', align: 'right', bold: true },
            { v: 0, kind: 'int', align: 'right', bold: true },
            { v: 3, kind: 'int', align: 'right', bold: true },
            { v: null, kind: 'text', align: 'left' },
          ],
        },
      ],
      notes: NOTES,
    });
  });

  it('excludes a submitted row in export mode, includes it in preview mode, and never counts it in the Total', async () => {
    const [submitted] = await db
      .insert(tendikKualifikasiTable)
      .values(row({ jenisId: jenis.get('Lainnya'), nSma: 5, status: 'submitted' }))
      .returning({ id: tendikKualifikasiTable.id });

    const exported = await compileTable1a5KualifikasiTendik(db, { prodiId, period, mode: 'export' });
    expect(exported.rows).toEqual([]);
    expect(exported.footer[0]!.cells.every((cell) => cell.v === null)).toBe(true);

    const previewed = await compileTable1a5KualifikasiTendik(db, { prodiId, period, mode: 'preview' });
    expect(previewed.rows).toHaveLength(1);
    expect(previewed.rows[0]!.entry).toEqual({ entityType: 'tendik_kualifikasi', id: submitted!.id, status: 'submitted' });
    expect(previewed.footer[0]!.cells.every((cell) => cell.v === null)).toBe(true);
  });

  it('never shows a draft row in either mode', async () => {
    await db.insert(tendikKualifikasiTable).values(row({ jenisId: jenis.get('Administrasi'), status: 'draft' }));

    expect((await compileTable1a5KualifikasiTendik(db, { prodiId, period, mode: 'preview' })).rows).toEqual([]);
  });

  it('ignores a row from a different academic year', async () => {
    await db.insert(tendikKualifikasiTable).values(row({ jenisId: jenis.get('Administrasi'), academicYearId: period.ts1.id, status: 'verified' }));

    expect((await compileTable1a5KualifikasiTendik(db, { prodiId, period, mode: 'export' })).rows).toEqual([]);
  });
});
