import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { BodyRow } from '@shared/types/table-model.type';
import type { ResolvedPeriod } from '@shared/types/period.type';
import { getTestDb } from '../../../../tests/helpers/get-test-db';
import { clearEntryTables } from '../../../../tests/helpers/clear-entry-tables';
import { createTestUserRow } from '../../../../tests/helpers/create-test-user-row';
import { seedAcademicYears } from '../../db/seed/seed-academic-years';
import { seedOrganisation } from '../../db/seed/seed-organisation';
import { seedReferenceLists } from '../../db/seed/seed-reference-lists';
import { academicYearTable } from '../../db/tables/academic-year.table';
import { identitasPengusulTable } from '../../db/tables/identitas-pengusul.table';
import { lkpsPeriodTable } from '../../db/tables/lkps-period.table';
import { periodAttachmentTable } from '../../db/tables/period-attachment.table';
import { periodTableFlagTable } from '../../db/tables/period-table-flag.table';
import { prodiTable } from '../../db/tables/prodi.table';
import { refOptionTable } from '../../db/tables/ref-option.table';
import { timPenyusunTable } from '../../db/tables/tim-penyusun.table';
import { uppsProgramTable } from '../../db/tables/upps-program.table';
import { resolvePeriodYears } from '../../features/period/lib/resolve-period-years';
import { compileIdentitasDaftarPs } from './identitas-daftar-ps.compiler';

const db = getTestDb();
const USER_ID = 'daftar-ps-compiler-cmp';
let prodiId: string;
let peringkat: Map<string, string>;
let period: ResolvedPeriod;

const HEADER = [
  [
    { label: 'No.', rowSpan: 2 },
    { label: 'Jenis Program', rowSpan: 2 },
    { label: 'Nama Program Studi', rowSpan: 2 },
    { label: 'Akreditasi Program Studi', colSpan: 3 },
    { label: 'Jumlah Mahasiswa saat TS', rowSpan: 2 },
  ],
  [{ label: 'Status/Peringkat' }, { label: 'No. dan Tgl. SK' }, { label: 'Tgl. Kadaluarsa' }],
];

const NOTES = ['4) Diisi dengan jumlah mahasiswa aktif di masing-masing PS saat TS.'];

function programRow(overrides: Record<string, unknown>) {
  return {
    prodiId,
    periodId: period.id,
    jenisProgram: 'Sarjana',
    skNomor: '[Nomor SK]',
    skTanggal: '2020-03-10',
    tanggalKadaluarsa: '2025-03-10',
    isSelf: false,
    ...overrides,
  };
}

function expectedRow(index: number, nama: string, peringkatLabel: string, jumlah: number | null, entry: BodyRow['entry']): BodyRow {
  return {
    variant: 'data',
    entry,
    cells: [
      { v: index, kind: 'int', align: 'center' },
      { v: 'Sarjana', kind: 'text', align: 'left' },
      { v: nama, kind: 'text', align: 'left' },
      { v: peringkatLabel, kind: 'text', align: 'left' },
      { v: '[Nomor SK], 10-03-2020', kind: 'text', align: 'left' },
      { v: '10-03-2025', kind: 'text', align: 'left' },
      { v: jumlah, kind: 'int', align: 'right' },
    ],
  };
}

beforeAll(async () => {
  await seedOrganisation(db);
  await seedAcademicYears(db);
  await seedReferenceLists(db);
  const [prodi] = await db.select({ id: prodiTable.id }).from(prodiTable).limit(1);
  prodiId = prodi!.id;
  const options = await db.select({ id: refOptionTable.id, label: refOptionTable.label }).from(refOptionTable).where(eq(refOptionTable.type, 'peringkat_akreditasi'));
  peringkat = new Map(options.map((option) => [option.label, option.id]));
  await createTestUserRow({ id: USER_ID, email: `${USER_ID}@test.local`, name: 'Daftar PS Compiler' });

  // Not the earliest year: `resolvePeriodYears` needs TS-1, TS-2 and TS-3 behind the anchor.
  const [tsYear] = await db.select().from(academicYearTable).where(eq(academicYearTable.startYear, 2025)).limit(1);
  await db.delete(periodTableFlagTable);
  await db.delete(periodAttachmentTable);
  await db.delete(identitasPengusulTable);
  await db.delete(uppsProgramTable);
  await db.delete(timPenyusunTable);
  await clearEntryTables();
  const [row] = await db.insert(lkpsPeriodTable).values({ prodiId, tsYearId: tsYear!.id, status: 'open', createdBy: USER_ID }).returning();
  period = await resolvePeriodYears(db, row!);
});

beforeEach(async () => {
  await db.delete(uppsProgramTable);
});

afterAll(async () => {
  await db.delete(periodTableFlagTable);
  await db.delete(periodAttachmentTable);
  await db.delete(identitasPengusulTable);
  await db.delete(uppsProgramTable);
  await db.delete(timPenyusunTable);
  await clearEntryTables();
});

describe('compileIdentitasDaftarPs', () => {
  it('compiles the verified rows, the merged Akreditasi header and the JUMLAH footer in export mode', async () => {
    const inserted = await db
      .insert(uppsProgramTable)
      .values([
        programRow({ namaPs: 'Bioteknologi', peringkatId: peringkat.get('Baik'), jumlahMahasiswaTs: 80, status: 'verified' }),
        programRow({ namaPs: 'Sistem Informasi', peringkatId: peringkat.get('Baik Sekali'), jumlahMahasiswaTs: 120, isSelf: true, status: 'verified' }),
        programRow({ namaPs: 'Teknologi Pangan', peringkatId: peringkat.get('Unggul'), jumlahMahasiswaTs: 50, status: 'submitted' }),
      ])
      .returning({ id: uppsProgramTable.id, namaPs: uppsProgramTable.namaPs });
    const idOf = (nama: string) => inserted.find((row) => row.namaPs === nama)!.id;

    const model = await compileIdentitasDaftarPs(db, { prodiId, period, mode: 'export' });

    expect(model).toEqual({
      code: 'Daftar PS',
      title: 'Daftar Program Studi di UPPS',
      header: HEADER,
      columnCount: 7,
      rows: [
        expectedRow(1, 'Bioteknologi', 'Baik', 80, { entityType: 'upps_program', id: idOf('Bioteknologi'), status: 'verified' }),
        expectedRow(2, 'Sistem Informasi', 'Baik Sekali', 120, { entityType: 'upps_program', id: idOf('Sistem Informasi'), status: 'verified' }),
      ],
      footer: [{ label: 'JUMLAH', labelColSpan: 6, cells: [{ v: 200, kind: 'int', align: 'right', bold: true }] }],
      notes: NOTES,
    });
  });

  it('adds the submitted row in preview mode but still sums only the verified ones', async () => {
    const inserted = await db
      .insert(uppsProgramTable)
      .values([
        programRow({ namaPs: 'Bioteknologi', peringkatId: peringkat.get('Baik'), jumlahMahasiswaTs: 80, status: 'verified' }),
        programRow({ namaPs: 'Sistem Informasi', peringkatId: peringkat.get('Baik Sekali'), jumlahMahasiswaTs: 120, isSelf: true, status: 'verified' }),
        programRow({ namaPs: 'Teknologi Pangan', peringkatId: peringkat.get('Unggul'), jumlahMahasiswaTs: 50, status: 'submitted' }),
      ])
      .returning({ id: uppsProgramTable.id, namaPs: uppsProgramTable.namaPs });
    const idOf = (nama: string) => inserted.find((row) => row.namaPs === nama)!.id;

    const model = await compileIdentitasDaftarPs(db, { prodiId, period, mode: 'preview' });

    expect(model).toEqual({
      code: 'Daftar PS',
      title: 'Daftar Program Studi di UPPS',
      header: HEADER,
      columnCount: 7,
      rows: [
        expectedRow(1, 'Bioteknologi', 'Baik', 80, { entityType: 'upps_program', id: idOf('Bioteknologi'), status: 'verified' }),
        expectedRow(2, 'Sistem Informasi', 'Baik Sekali', 120, { entityType: 'upps_program', id: idOf('Sistem Informasi'), status: 'verified' }),
        expectedRow(3, 'Teknologi Pangan', 'Unggul', 50, { entityType: 'upps_program', id: idOf('Teknologi Pangan'), status: 'submitted' }),
      ],
      footer: [{ label: 'JUMLAH', labelColSpan: 6, cells: [{ v: 200, kind: 'int', align: 'right', bold: true }] }],
      notes: NOTES,
    });
  });

  it('shows "Tidak ada data" and an empty JUMLAH when nothing qualifies, and skips draft and deleted rows', async () => {
    await db.insert(uppsProgramTable).values([
      programRow({ namaPs: 'Bioteknologi', peringkatId: peringkat.get('Baik'), jumlahMahasiswaTs: 80, status: 'draft' }),
      programRow({ namaPs: 'Teknologi Pangan', peringkatId: peringkat.get('Unggul'), jumlahMahasiswaTs: 50, status: 'verified', deletedAt: new Date() }),
    ]);

    const model = await compileIdentitasDaftarPs(db, { prodiId, period, mode: 'preview' });

    expect(model.rows).toEqual([{ variant: 'derived', cells: [{ v: 'Tidak ada data', align: 'center', colSpan: 7 }] }]);
    expect(model.footer).toEqual([{ label: 'JUMLAH', labelColSpan: 6, cells: [{ v: null, kind: 'int', align: 'right', bold: true }] }]);
    expect(model.notes).toEqual(NOTES);
  });

  it('prints "—" for an unresolved Peringkat and for a missing No. and Tgl. SK', async () => {
    const [row] = await db
      .insert(uppsProgramTable)
      .values(programRow({ namaPs: 'Bioteknologi', peringkatId: null, skNomor: null, skTanggal: null, tanggalKadaluarsa: null, jumlahMahasiswaTs: null, status: 'verified' }))
      .returning({ id: uppsProgramTable.id });

    const model = await compileIdentitasDaftarPs(db, { prodiId, period, mode: 'export' });

    expect(model.rows).toEqual([
      {
        variant: 'data',
        entry: { entityType: 'upps_program', id: row!.id, status: 'verified' },
        cells: [
          { v: 1, kind: 'int', align: 'center' },
          { v: 'Sarjana', kind: 'text', align: 'left' },
          { v: 'Bioteknologi', kind: 'text', align: 'left' },
          { v: null, kind: 'text', align: 'left' },
          { v: null, kind: 'text', align: 'left' },
          { v: null, kind: 'text', align: 'left' },
          { v: null, kind: 'int', align: 'right' },
        ],
      },
    ]);
  });
});
