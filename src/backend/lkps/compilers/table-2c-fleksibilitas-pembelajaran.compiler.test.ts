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
import { evidenceLinkTable } from '../../db/tables/evidence-link.table';
import { fileTable } from '../../db/tables/file.table';
import { fleksibilitasTable } from '../../db/tables/fleksibilitas.table';
import { fleksibilitasTahunTable } from '../../db/tables/fleksibilitas-tahun.table';
import { lkpsPeriodTable } from '../../db/tables/lkps-period.table';
import { mhsDataTable } from '../../db/tables/mhs-data.table';
import { prodiTable } from '../../db/tables/prodi.table';
import { refOptionTable } from '../../db/tables/ref-option.table';
import { resolvePeriodYears } from '../../features/period/lib/resolve-period-years';
import { compileTable2cFleksibilitasPembelajaran } from './table-2c-fleksibilitas-pembelajaran.compiler';

const db = getTestDb();
const USER_ID = 'flx-compiler-cmp';
let prodiId: string;
let period: ResolvedPeriod;
let bentukId: string;
let bentukLabel: string;

const AKTIF_ROW = {
  dayaTampung: 100,
  pendaftar: 50,
  pendaftarAfirmasi: 0,
  pendaftarKk: 0,
  baruRegDiterima: 20,
  baruRegAfirmasi: 0,
  baruRegKk: 0,
  baruRplDiterima: 0,
  baruRplAfirmasi: 0,
  baruRplKk: 0,
  aktifRegDiterima: 40,
  aktifRegAfirmasi: 0,
  aktifRegKk: 0,
  aktifRplDiterima: 0,
  aktifRplAfirmasi: 0,
  aktifRplKk: 0,
};

beforeAll(async () => {
  await seedOrganisation(db);
  await seedAcademicYears(db);
  await seedReferenceLists(db);
  const [prodi] = await db.select({ id: prodiTable.id }).from(prodiTable).limit(1);
  prodiId = prodi!.id;
  await createTestUserRow({ id: USER_ID, email: `${USER_ID}@test.local`, name: 'Fleksibilitas Compiler' });

  const [bentuk] = await db.select({ id: refOptionTable.id, label: refOptionTable.label }).from(refOptionTable).where(eq(refOptionTable.type, 'bentuk_pembelajaran')).limit(1);
  bentukId = bentuk!.id;
  bentukLabel = bentuk!.label;

  // Not the earliest year: `resolvePeriodYears` needs TS-1, TS-2 and TS-3 behind the anchor.
  const [tsYear] = await db.select().from(academicYearTable).where(eq(academicYearTable.startYear, 2025)).limit(1);
  await clearEntryTables();
  const [row] = await db.insert(lkpsPeriodTable).values({ prodiId, tsYearId: tsYear!.id, status: 'open', createdBy: USER_ID }).returning();
  period = await resolvePeriodYears(db, row!);
});

beforeEach(async () => {
  await db.delete(evidenceLinkTable);
  await db.delete(fileTable);
  await db.delete(fleksibilitasTahunTable);
  await db.delete(fleksibilitasTable);
  await db.delete(mhsDataTable);
});

afterAll(async () => {
  await db.delete(evidenceLinkTable);
  await db.delete(fileTable);
  await db.delete(mhsDataTable);
  await clearEntryTables();
});

async function uploadFile(name: string): Promise<string> {
  const [file] = await db
    .insert(fileTable)
    .values({ prodiId, storageKey: `test/${name}`, originalName: name, mime: 'application/pdf', sizeBytes: 100, sha256: name, uploadedBy: USER_ID })
    .returning({ id: fileTable.id });
  return file!.id;
}

describe('compileTable2cFleksibilitasPembelajaran', () => {
  it('orders reference rows by ref_option.sort then custom labels alphabetically, with the derived and subheader rows first', async () => {
    const [refRow] = await db.insert(fleksibilitasTable).values({ prodiId, bentukId, status: 'verified' }).returning({ id: fleksibilitasTable.id });
    const [blended] = await db.insert(fleksibilitasTable).values({ prodiId, labelCustom: 'Blended Learning', status: 'verified' }).returning({ id: fleksibilitasTable.id });
    const [daring] = await db.insert(fleksibilitasTable).values({ prodiId, labelCustom: 'Kelas Daring', status: 'verified' }).returning({ id: fleksibilitasTable.id });
    await db.insert(fleksibilitasTahunTable).values({ fleksibilitasId: refRow!.id, academicYearId: period.ts.id, jumlah: 10 });
    await db.insert(mhsDataTable).values({ prodiId, academicYearId: period.ts.id, status: 'verified', ...AKTIF_ROW });

    const model = await compileTable2cFleksibilitasPembelajaran(db, { prodiId, period, mode: 'export' });

    expect(model.code).toBe('2.C');
    expect(model.title).toBe('Tabel 2.C Fleksibilitas Dalam Proses Pembelajaran');
    expect(model.header).toEqual([[{ label: 'Tahun Akademik' }, { label: 'TS-2' }, { label: 'TS-1' }, { label: 'TS' }, { label: 'Link Bukti' }]]);
    expect(model.columnCount).toBe(5);

    expect(model.rows[0]).toEqual({
      variant: 'derived',
      cells: [
        { v: 'Jumlah Mahasiswa Aktif', kind: 'text', align: 'left' },
        { v: null, kind: 'int', align: 'right' },
        { v: null, kind: 'int', align: 'right' },
        { v: 40, kind: 'int', align: 'right' },
        { v: null, kind: 'text', align: 'left' },
      ],
    });
    expect(model.rows[1]).toEqual({
      variant: 'subheader',
      cells: [
        { v: 'Bentuk Pembelajaran', kind: 'text', align: 'left' },
        { v: 'Jumlah mahasiswa untuk setiap bentuk pembelajaran', kind: 'text', align: 'center', colSpan: 3 },
        { v: null, kind: 'text', align: 'left' },
      ],
    });

    const entryRows = model.rows.slice(2);
    expect(entryRows.map((row) => row.cells[0]!.v)).toEqual([bentukLabel, 'Blended Learning', 'Kelas Daring']);
    expect(entryRows[0]).toMatchObject({ entry: { entityType: 'fleksibilitas', id: refRow!.id, status: 'verified' } });
    expect(entryRows[0]!.cells).toEqual([
      { v: bentukLabel, kind: 'text', align: 'left' },
      { v: null, kind: 'int', align: 'right' },
      { v: null, kind: 'int', align: 'right' },
      { v: 10, kind: 'int', align: 'right' },
      { v: null, kind: 'evidence', align: 'left' },
    ]);
    expect(entryRows.find((row) => row.entry?.id === blended!.id)).toBeDefined();
    expect(entryRows.find((row) => row.entry?.id === daring!.id)).toBeDefined();
  });

  it('attaches evidence to its entry row', async () => {
    const [row] = await db.insert(fleksibilitasTable).values({ prodiId, labelCustom: 'RPL Mandiri', status: 'verified' }).returning({ id: fleksibilitasTable.id });
    const fileId = await uploadFile('bukti-rpl.pdf');
    await db.insert(evidenceLinkTable).values({ fileId, entityType: 'fleksibilitas', entityId: row!.id, slot: 'bukti', createdBy: USER_ID });

    const model = await compileTable2cFleksibilitasPembelajaran(db, { prodiId, period, mode: 'export' });

    expect(model.rows[2]!.cells[4]).toEqual({ v: 'bukti-rpl.pdf', kind: 'evidence', align: 'left', evidence: [{ fileId, name: 'bukti-rpl.pdf' }] });
  });

  it('excludes a submitted row in export mode and includes it in preview mode', async () => {
    await db.insert(fleksibilitasTable).values({ prodiId, labelCustom: 'Hanya Diajukan', status: 'submitted' });

    const exportRows = (await compileTable2cFleksibilitasPembelajaran(db, { prodiId, period, mode: 'export' })).rows.slice(2);
    expect(exportRows).toEqual([]);

    const previewRows = (await compileTable2cFleksibilitasPembelajaran(db, { prodiId, period, mode: 'preview' })).rows.slice(2);
    expect(previewRows).toHaveLength(1);
  });

  it('never shows a draft row in either mode', async () => {
    await db.insert(fleksibilitasTable).values({ prodiId, labelCustom: 'Draf', status: 'draft' });

    const model = await compileTable2cFleksibilitasPembelajaran(db, { prodiId, period, mode: 'preview' });
    expect(model.rows.slice(2)).toEqual([]);
  });

  it('sums only verified rows into the Jumlah footer, leaving the Link Bukti footer cell blank', async () => {
    const [verified] = await db.insert(fleksibilitasTable).values({ prodiId, bentukId, status: 'verified' }).returning({ id: fleksibilitasTable.id });
    await db.insert(fleksibilitasTable).values({ prodiId, labelCustom: 'Belum Terverifikasi', status: 'submitted' }).returning({ id: fleksibilitasTable.id });
    await db.insert(fleksibilitasTahunTable).values({ fleksibilitasId: verified!.id, academicYearId: period.ts2.id, jumlah: 7 });

    const model = await compileTable2cFleksibilitasPembelajaran(db, { prodiId, period, mode: 'preview' });

    expect(model.footer[0]).toEqual({
      label: 'Jumlah',
      labelColSpan: 1,
      cells: [
        { v: 7, kind: 'int', align: 'right', bold: true },
        { v: null, kind: 'int', align: 'right', bold: true },
        { v: null, kind: 'int', align: 'right', bold: true },
        { v: null, kind: 'text', align: 'left' },
      ],
    });
  });

  it('computes Persentase against Jumlah Mahasiswa Aktif, and prints "—" for a year with no verified 2.A.1 row (missing-2.A.1 case)', async () => {
    const [verified] = await db.insert(fleksibilitasTable).values({ prodiId, bentukId, status: 'verified' }).returning({ id: fleksibilitasTable.id });
    await db.insert(fleksibilitasTahunTable).values([
      { fleksibilitasId: verified!.id, academicYearId: period.ts2.id, jumlah: 20 },
      { fleksibilitasId: verified!.id, academicYearId: period.ts.id, jumlah: 15 },
    ]);
    // Only TS-2 has a verified 2.A.1 row; TS-1 and TS have none (the missing-source case).
    await db.insert(mhsDataTable).values({ prodiId, academicYearId: period.ts2.id, status: 'verified', ...AKTIF_ROW });

    const model = await compileTable2cFleksibilitasPembelajaran(db, { prodiId, period, mode: 'export' });

    expect(model.rows[0]!.cells).toEqual([
      { v: 'Jumlah Mahasiswa Aktif', kind: 'text', align: 'left' },
      { v: 40, kind: 'int', align: 'right' },
      { v: null, kind: 'int', align: 'right' },
      { v: null, kind: 'int', align: 'right' },
      { v: null, kind: 'text', align: 'left' },
    ]);

    expect(model.footer[1]).toEqual({
      label: 'Persentase',
      labelColSpan: 1,
      cells: [
        { v: 50, kind: 'percent', align: 'right', bold: true }, // 20 / 40 × 100
        { v: null, kind: 'percent', align: 'right', bold: true }, // no verified Jumlah Mahasiswa Aktif for TS-1
        { v: null, kind: 'percent', align: 'right', bold: true }, // no verified Jumlah Mahasiswa Aktif for TS
        { v: null, kind: 'text', align: 'left' },
      ],
    });
  });
});
