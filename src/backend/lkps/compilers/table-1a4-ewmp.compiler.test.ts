import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { ResolvedPeriod } from '@shared/types/period.type';
import { getTestDb } from '../../../../tests/helpers/get-test-db';
import { clearEntryTables } from '../../../../tests/helpers/clear-entry-tables';
import { createTestUserRow } from '../../../../tests/helpers/create-test-user-row';
import { seedAcademicYears } from '../../db/seed/seed-academic-years';
import { seedOrganisation } from '../../db/seed/seed-organisation';
import { academicYearTable } from '../../db/tables/academic-year.table';
import { dosenTable } from '../../db/tables/dosen.table';
import { ewmpTable } from '../../db/tables/ewmp.table';
import { lkpsPeriodTable } from '../../db/tables/lkps-period.table';
import { prodiTable } from '../../db/tables/prodi.table';
import { resolvePeriodYears } from '../../features/period/lib/resolve-period-years';
import { compileTable1a4Ewmp } from './table-1a4-ewmp.compiler';

const db = getTestDb();
const USER_ID = 'ewmp-cmp';
let prodiId: string;
let dosen: Map<string, string>;
let period: ResolvedPeriod;

const HEADER = [
  [
    { label: 'No.', rowSpan: 2 },
    { label: 'Nama DTPR', rowSpan: 2 },
    { label: 'SKS Pengajaran Pada', colSpan: 3 },
    { label: 'SKS Penelitian', rowSpan: 2 },
    { label: 'SKS Pengabdian kepada Masyarakat', rowSpan: 2 },
    { label: 'SKS Manajemen', colSpan: 2 },
    { label: 'Total SKS', rowSpan: 2 },
  ],
  [{ label: 'PS Sendiri' }, { label: 'PS Lain, PT Sendiri' }, { label: 'PT Lain' }, { label: 'PT Sendiri' }, { label: 'PT Lain' }],
];

const NOTES = [
  '1) SKS pengajaran sama dengan sks mata kuliah yang diajarkan.',
  '2) SKS penelitian dan pengabdian kepada masyarakat dihitung sesuai dengan peraturan yang berlaku di Perguruan Tinggi.',
  '3) SKS (beban kerja) manajemen: rektor/direktur politeknik 12 sks; pembantu rektor/dekan/ketua sekolah tinggi/direktur akademi 10 sks; ketua lembaga/kepala UPT 8 sks; pembantu dekan/ketua jurusan/kepala pusat/ketua senat akademik/ketua senat fakultas 6 sks; sekretaris jurusan/sekretaris pusat/sekretaris senat akademik/sekretaris senat universitas/sekretaris senat fakultas/kepala lab. atau studio/kepala balai/ketua PS 4 sks; sekretaris PS 3 sks.',
  '* Diisi dengan jumlah dari masing-masing kolom. ** Diisi dengan rata-rata dari masing-masing kolom.',
];

function row(overrides: Partial<typeof ewmpTable.$inferInsert>): typeof ewmpTable.$inferInsert {
  return {
    prodiId,
    academicYearId: period.ts.id,
    dosenId: dosen.get('Ani')!,
    sksPsSendiri: '0',
    sksPsLainPtSendiri: '0',
    sksPtLain: '0',
    sksPenelitian: '0',
    sksPkm: '0',
    sksManPtSendiri: '0',
    sksManPtLain: '0',
    ...overrides,
  };
}

beforeAll(async () => {
  await seedOrganisation(db);
  await seedAcademicYears(db);
  const [prodi] = await db.select({ id: prodiTable.id }).from(prodiTable).limit(1);
  prodiId = prodi!.id;
  await createTestUserRow({ id: USER_ID, email: `${USER_ID}@test.local`, name: 'Ewmp Compiler' });

  // Not the earliest year: `resolvePeriodYears` needs TS-1, TS-2 and TS-3 behind the anchor.
  const [tsYear] = await db.select().from(academicYearTable).where(eq(academicYearTable.startYear, 2025)).limit(1);
  await clearEntryTables();
  const [periodRow] = await db.insert(lkpsPeriodTable).values({ prodiId, tsYearId: tsYear!.id, status: 'open', createdBy: USER_ID }).returning();
  period = await resolvePeriodYears(db, periodRow!);

  const dosenRows = await db
    .insert(dosenTable)
    .values([
      { prodiId, nidn: '0401019001', nama: 'Dr. Ani' },
      { prodiId, nidn: '0401019002', nama: 'Dr. Budi' },
      { prodiId, nidn: '0401019003', nama: 'Dr. Citra' },
    ])
    .returning({ id: dosenTable.id, nama: dosenTable.nama });
  dosen = new Map(dosenRows.map((d) => [d.nama.replace('Dr. ', ''), d.id]));
});

beforeEach(async () => {
  await db.delete(ewmpTable);
});

afterAll(async () => {
  await db.delete(ewmpTable);
  await db.delete(dosenTable);
  await clearEntryTables();
});

describe('compileTable1a4Ewmp', () => {
  it('compiles verified rows ordered by Nama DTPR A–Z, computes Total SKS, and sums/averages the footers', async () => {
    const inserted = await db
      .insert(ewmpTable)
      .values([
        row({ dosenId: dosen.get('Ani'), sksPsSendiri: '3', sksPtLain: '3', sksPenelitian: '3', sksManPtSendiri: '3', status: 'verified' }),
        row({ dosenId: dosen.get('Budi'), sksPsSendiri: '3', sksPsLainPtSendiri: '3', sksPenelitian: '3', sksPkm: '3', status: 'verified' }),
        row({ dosenId: dosen.get('Citra'), sksPsSendiri: '3', sksPsLainPtSendiri: '6', sksPtLain: '3', sksPkm: '3', sksManPtLain: '3', status: 'verified' }),
      ])
      .returning({ id: ewmpTable.id, dosenId: ewmpTable.dosenId });
    const idOf = (dosenId: string | undefined) => inserted.find((record) => record.dosenId === dosenId)!.id;

    const model = await compileTable1a4Ewmp(db, { prodiId, period, mode: 'export' });

    expect(model).toEqual({
      code: '1.A.4',
      title: 'Tabel 1.A.4 Rata-rata Beban DTPR per semester (EWMP) pada TS',
      header: HEADER,
      columnCount: 10,
      rows: [
        {
          variant: 'data',
          entry: { entityType: 'ewmp', id: idOf(dosen.get('Ani')), status: 'verified' },
          cells: [
            { v: 1, kind: 'int', align: 'center' },
            { v: 'Dr. Ani', kind: 'text', align: 'left' },
            { v: 3, kind: 'dec', align: 'right' },
            { v: 0, kind: 'dec', align: 'right' },
            { v: 3, kind: 'dec', align: 'right' },
            { v: 3, kind: 'dec', align: 'right' },
            { v: 0, kind: 'dec', align: 'right' },
            { v: 3, kind: 'dec', align: 'right' },
            { v: 0, kind: 'dec', align: 'right' },
            { v: 12, kind: 'dec', align: 'right' },
          ],
        },
        {
          variant: 'data',
          entry: { entityType: 'ewmp', id: idOf(dosen.get('Budi')), status: 'verified' },
          cells: [
            { v: 2, kind: 'int', align: 'center' },
            { v: 'Dr. Budi', kind: 'text', align: 'left' },
            { v: 3, kind: 'dec', align: 'right' },
            { v: 3, kind: 'dec', align: 'right' },
            { v: 0, kind: 'dec', align: 'right' },
            { v: 3, kind: 'dec', align: 'right' },
            { v: 3, kind: 'dec', align: 'right' },
            { v: 0, kind: 'dec', align: 'right' },
            { v: 0, kind: 'dec', align: 'right' },
            { v: 12, kind: 'dec', align: 'right' },
          ],
        },
        {
          variant: 'data',
          entry: { entityType: 'ewmp', id: idOf(dosen.get('Citra')), status: 'verified' },
          cells: [
            { v: 3, kind: 'int', align: 'center' },
            { v: 'Dr. Citra', kind: 'text', align: 'left' },
            { v: 3, kind: 'dec', align: 'right' },
            { v: 6, kind: 'dec', align: 'right' },
            { v: 3, kind: 'dec', align: 'right' },
            { v: 0, kind: 'dec', align: 'right' },
            { v: 3, kind: 'dec', align: 'right' },
            { v: 0, kind: 'dec', align: 'right' },
            { v: 3, kind: 'dec', align: 'right' },
            { v: 18, kind: 'dec', align: 'right' },
          ],
        },
      ],
      footer: [
        {
          label: 'Jumlah',
          labelColSpan: 2,
          cells: [
            { v: 9, kind: 'dec', align: 'right', bold: true },
            { v: 9, kind: 'dec', align: 'right', bold: true },
            { v: 6, kind: 'dec', align: 'right', bold: true },
            { v: 6, kind: 'dec', align: 'right', bold: true },
            { v: 6, kind: 'dec', align: 'right', bold: true },
            { v: 3, kind: 'dec', align: 'right', bold: true },
            { v: 3, kind: 'dec', align: 'right', bold: true },
            { v: 42, kind: 'dec', align: 'right', bold: true },
          ],
        },
        {
          label: 'Rata-rata',
          labelColSpan: 2,
          cells: [
            { v: 3, kind: 'dec', align: 'right', bold: true },
            { v: 3, kind: 'dec', align: 'right', bold: true },
            { v: 2, kind: 'dec', align: 'right', bold: true },
            { v: 2, kind: 'dec', align: 'right', bold: true },
            { v: 2, kind: 'dec', align: 'right', bold: true },
            { v: 1, kind: 'dec', align: 'right', bold: true },
            { v: 1, kind: 'dec', align: 'right', bold: true },
            { v: 14, kind: 'dec', align: 'right', bold: true },
          ],
        },
      ],
      notes: NOTES,
    });
  });

  it('excludes a submitted row in export mode, includes it in preview mode, and never counts it in either footer', async () => {
    const [submitted] = await db
      .insert(ewmpTable)
      .values(row({ dosenId: dosen.get('Budi'), sksPsSendiri: '6', status: 'submitted' }))
      .returning({ id: ewmpTable.id });

    const exported = await compileTable1a4Ewmp(db, { prodiId, period, mode: 'export' });
    expect(exported.rows).toEqual([]);
    expect(exported.footer[0]!.cells.every((cell) => cell.v === null)).toBe(true);
    expect(exported.footer[1]!.cells.every((cell) => cell.v === null)).toBe(true);

    const previewed = await compileTable1a4Ewmp(db, { prodiId, period, mode: 'preview' });
    expect(previewed.rows).toHaveLength(1);
    expect(previewed.rows[0]!.entry).toEqual({ entityType: 'ewmp', id: submitted!.id, status: 'submitted' });
    expect(previewed.footer[0]!.cells.every((cell) => cell.v === null)).toBe(true);
    expect(previewed.footer[1]!.cells.every((cell) => cell.v === null)).toBe(true);
  });

  it('never shows a draft row in either mode', async () => {
    await db.insert(ewmpTable).values(row({ dosenId: dosen.get('Ani'), status: 'draft' }));

    expect((await compileTable1a4Ewmp(db, { prodiId, period, mode: 'preview' })).rows).toEqual([]);
  });

  it('ignores a row from a different academic year', async () => {
    await db.insert(ewmpTable).values(row({ dosenId: dosen.get('Ani'), academicYearId: period.ts1.id, status: 'verified' }));

    expect((await compileTable1a4Ewmp(db, { prodiId, period, mode: 'export' })).rows).toEqual([]);
  });
});
