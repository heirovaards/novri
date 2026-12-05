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
import { dosenTable } from '../../db/tables/dosen.table';
import { dosenYearTable } from '../../db/tables/dosen-year.table';
import { evidenceLinkTable } from '../../db/tables/evidence-link.table';
import { fileTable } from '../../db/tables/file.table';
import { lkpsPeriodTable } from '../../db/tables/lkps-period.table';
import { pengembanganDtprTable } from '../../db/tables/pengembangan-dtpr.table';
import { prodiTable } from '../../db/tables/prodi.table';
import { refOptionTable } from '../../db/tables/ref-option.table';
import { resolvePeriodYears } from '../../features/period/lib/resolve-period-years';
import { compileTable3a3PengembanganDtpr } from './table-3a3-pengembangan-dtpr.compiler';

const db = getTestDb();
const USER_ID = 'pdtpr-compiler-cmp';
let prodiId: string;
let period: ResolvedPeriod;
let tugasBelajarId: string;
let tugasBelajarLabel: string;
let sertifikasiId: string;
let dosenAId: string;
let dosenBId: string;

async function uploadFile(name: string): Promise<string> {
  const [file] = await db
    .insert(fileTable)
    .values({ prodiId, storageKey: `test/${name}`, originalName: name, mime: 'application/pdf', sizeBytes: 100, sha256: name, uploadedBy: USER_ID })
    .returning({ id: fileTable.id });
  return file!.id;
}

beforeAll(async () => {
  await seedOrganisation(db);
  await seedAcademicYears(db);
  await seedReferenceLists(db);
  const [prodi] = await db.select({ id: prodiTable.id }).from(prodiTable).limit(1);
  prodiId = prodi!.id;
  await createTestUserRow({ id: USER_ID, email: `${USER_ID}@test.local`, name: 'Pengembangan DTPR Compiler' });

  const options = await db.select({ id: refOptionTable.id, label: refOptionTable.label }).from(refOptionTable).where(eq(refOptionTable.type, 'jenis_pengembangan_dtpr'));
  const tugasBelajar = options.find((option) => option.label === 'Tugas Belajar')!;
  tugasBelajarId = tugasBelajar.id;
  tugasBelajarLabel = tugasBelajar.label;
  sertifikasiId = options.find((option) => option.label === 'Sertifikasi Kompetensi')!.id;

  // Not the earliest year: `resolvePeriodYears` needs TS-1, TS-2 and TS-3 behind the anchor.
  const [tsYear] = await db.select().from(academicYearTable).where(eq(academicYearTable.startYear, 2025)).limit(1);
  await clearEntryTables();
  const [row] = await db.insert(lkpsPeriodTable).values({ prodiId, tsYearId: tsYear!.id, status: 'open', createdBy: USER_ID }).returning();
  period = await resolvePeriodYears(db, row!);
});

beforeEach(async () => {
  await db.delete(evidenceLinkTable);
  await db.delete(fileTable);
  await db.delete(pengembanganDtprTable);
  await db.delete(dosenYearTable);
  await db.delete(dosenTable);

  const [a] = await db.insert(dosenTable).values({ prodiId, nidn: '0401019090', nama: 'Dr. Awal' }).returning({ id: dosenTable.id });
  const [b] = await db.insert(dosenTable).values({ prodiId, nidn: '0401019091', nama: 'Dr. Besar' }).returning({ id: dosenTable.id });
  dosenAId = a!.id;
  dosenBId = b!.id;
});

afterAll(async () => {
  await db.delete(evidenceLinkTable);
  await db.delete(fileTable);
  await db.delete(pengembanganDtprTable);
  await db.delete(dosenYearTable);
  await db.delete(dosenTable);
  await clearEntryTables();
});

async function insertRow(values: Partial<typeof pengembanganDtprTable.$inferInsert>): Promise<string> {
  const merged = { prodiId, dosenId: dosenAId, academicYearId: period.ts.id, jenisId: tugasBelajarId, status: 'verified' as const, ...values };
  const [row] = await db
    .insert(pengembanganDtprTable)
    .values({ ...merged, ownerDosenId: merged.dosenId })
    .returning({ id: pengembanganDtprTable.id });
  return row!.id;
}

describe('compileTable3a3PengembanganDtpr', () => {
  it('builds the header, the derived "Jumlah Dosen DTPR" row and the subheader row', async () => {
    await db.insert(dosenYearTable).values([
      { dosenId: dosenAId, academicYearId: period.ts.id, isDtpr: true },
      { dosenId: dosenBId, academicYearId: period.ts.id, isDtpr: true },
      { dosenId: dosenAId, academicYearId: period.ts1.id, isDtpr: true },
    ]);

    const model = await compileTable3a3PengembanganDtpr(db, { prodiId, period, mode: 'export' });

    expect(model.code).toBe('3.A.3');
    expect(model.title).toBe('Tabel 3.A.3 Pengembangan DTPR di Bidang Penelitian');
    expect(model.header).toEqual([[{ label: 'Tahun Akademik', colSpan: 2 }, { label: 'TS-2' }, { label: 'TS-1' }, { label: 'TS' }, { label: 'Link Bukti' }]]);
    expect(model.columnCount).toBe(6);
    expect(model.footer).toEqual([]);
    expect(model.notes).toEqual(['Keterangan: Pengisian data tidak berulang, jika dosen dikirim tugas belajar di tahun TS-3, maka tidak lagi dihitung di TS-2.']);

    expect(model.rows[0]).toEqual({
      variant: 'derived',
      cells: [
        { v: 'Jumlah Dosen DTPR', kind: 'text', align: 'left', colSpan: 2 },
        { v: null, kind: 'int', align: 'right' },
        { v: 1, kind: 'int', align: 'right' },
        { v: 2, kind: 'int', align: 'right' },
        { v: null, kind: 'text', align: 'left' },
      ],
    });
    expect(model.rows[1]).toEqual({
      variant: 'subheader',
      cells: [
        { v: 'Jenis Pengembangan DTPR', kind: 'text', align: 'left' },
        { v: 'Nama DTPR', kind: 'text', align: 'left' },
        { v: 'Jumlah', kind: 'text', align: 'center', colSpan: 3 },
        { v: null, kind: 'text', align: 'left' },
      ],
    });
  });

  it('groups by (Jenis, DTPR) across years into one row, ordered by Jenis sort then Nama DTPR', async () => {
    const first = await insertRow({ dosenId: dosenAId, jenisId: tugasBelajarId, academicYearId: period.ts2.id });
    const second = await insertRow({ dosenId: dosenAId, jenisId: tugasBelajarId, academicYearId: period.ts.id });
    await insertRow({ dosenId: dosenBId, jenisId: sertifikasiId, academicYearId: period.ts1.id });

    const model = await compileTable3a3PengembanganDtpr(db, { prodiId, period, mode: 'export' });
    const dataRows = model.rows.slice(2);

    expect(dataRows).toHaveLength(2);
    expect(dataRows[0]).toMatchObject({
      entry: { entityType: 'pengembangan_dtpr', status: 'verified' },
      cells: [
        { v: tugasBelajarLabel, kind: 'text', align: 'left' },
        { v: 'Dr. Awal', kind: 'text', align: 'left' },
        { v: 1, kind: 'int', align: 'right' },
        { v: null, kind: 'int', align: 'right' },
        { v: 1, kind: 'int', align: 'right' },
        { v: null, kind: 'evidence', align: 'left' },
      ],
    });
    expect([first, second]).toContain((dataRows[0] as { entry?: { id: string } }).entry?.id);
    expect(dataRows[1]!.cells.slice(0, 2)).toEqual([
      { v: 'Sertifikasi Kompetensi', kind: 'text', align: 'left' },
      { v: 'Dr. Besar', kind: 'text', align: 'left' },
    ]);
  });

  it('merges evidence across the group’s entities into one Link Bukti cell', async () => {
    const ts2Id = await insertRow({ dosenId: dosenAId, jenisId: tugasBelajarId, academicYearId: period.ts2.id });
    const tsId = await insertRow({ dosenId: dosenAId, jenisId: tugasBelajarId, academicYearId: period.ts.id });
    const fileTs2 = await uploadFile('bukti-ts2.pdf');
    const fileTs = await uploadFile('bukti-ts.pdf');
    await db.insert(evidenceLinkTable).values([
      { fileId: fileTs2, entityType: 'pengembangan_dtpr', entityId: ts2Id, slot: 'bukti', createdBy: USER_ID },
      { fileId: fileTs, entityType: 'pengembangan_dtpr', entityId: tsId, slot: 'bukti', createdBy: USER_ID },
    ]);

    const model = await compileTable3a3PengembanganDtpr(db, { prodiId, period, mode: 'export' });
    const row = model.rows[2]!;

    expect(row.cells[5]).toMatchObject({ kind: 'evidence', evidence: expect.arrayContaining([{ fileId: fileTs2, name: 'bukti-ts2.pdf' }, { fileId: fileTs, name: 'bukti-ts.pdf' }]) });
  });

  it('widens the group’s status to the least-verified member', async () => {
    await insertRow({ dosenId: dosenAId, jenisId: tugasBelajarId, academicYearId: period.ts2.id, status: 'verified' });
    const submittedId = await insertRow({ dosenId: dosenAId, jenisId: tugasBelajarId, academicYearId: period.ts.id, status: 'submitted' });

    const model = await compileTable3a3PengembanganDtpr(db, { prodiId, period, mode: 'preview' });

    expect(model.rows[2]).toMatchObject({ entry: { id: submittedId, status: 'submitted' } });
  });

  it('excludes a submitted-only group in export mode and includes it in preview mode', async () => {
    await insertRow({ status: 'submitted' });

    const exportRows = (await compileTable3a3PengembanganDtpr(db, { prodiId, period, mode: 'export' })).rows.slice(2);
    expect(exportRows).toEqual([]);

    const previewRows = (await compileTable3a3PengembanganDtpr(db, { prodiId, period, mode: 'preview' })).rows.slice(2);
    expect(previewRows).toHaveLength(1);
  });

  it('never shows a draft row in either mode, and skips a draft with no Jenis chosen yet', async () => {
    await insertRow({ status: 'draft', jenisId: null });

    const model = await compileTable3a3PengembanganDtpr(db, { prodiId, period, mode: 'preview' });
    expect(model.rows.slice(2)).toEqual([]);
  });
});
