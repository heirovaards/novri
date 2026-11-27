import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { ResolvedPeriod } from '@shared/types/period.type';
import { getTestDb } from '../../../../tests/helpers/get-test-db';
import { clearEntryTables } from '../../../../tests/helpers/clear-entry-tables';
import { createTestUserRow } from '../../../../tests/helpers/create-test-user-row';
import { seedAcademicYears } from '../../db/seed/seed-academic-years';
import { seedOrganisation } from '../../db/seed/seed-organisation';
import { academicYearTable } from '../../db/tables/academic-year.table';
import { evidenceLinkTable } from '../../db/tables/evidence-link.table';
import { fileTable } from '../../db/tables/file.table';
import { lkpsPeriodTable } from '../../db/tables/lkps-period.table';
import { mhsAsalTable } from '../../db/tables/mhs-asal.table';
import { mhsAsalTahunTable } from '../../db/tables/mhs-asal-tahun.table';
import { prodiTable } from '../../db/tables/prodi.table';
import { resolvePeriodYears } from '../../features/period/lib/resolve-period-years';
import { compileTable2a2AsalMahasiswa } from './table-2a2-asal-mahasiswa.compiler';

const db = getTestDb();
const USER_ID = 'asal-compiler-cmp';
let prodiId: string;
let period: ResolvedPeriod;

beforeAll(async () => {
  await seedOrganisation(db);
  await seedAcademicYears(db);
  const [prodi] = await db.select({ id: prodiTable.id }).from(prodiTable).limit(1);
  prodiId = prodi!.id;
  await createTestUserRow({ id: USER_ID, email: `${USER_ID}@test.local`, name: 'Asal Compiler' });

  // Not the earliest year: `resolvePeriodYears` needs TS-1, TS-2 and TS-3 behind the anchor.
  const [tsYear] = await db.select().from(academicYearTable).where(eq(academicYearTable.startYear, 2025)).limit(1);
  await clearEntryTables();
  const [row] = await db.insert(lkpsPeriodTable).values({ prodiId, tsYearId: tsYear!.id, status: 'open', createdBy: USER_ID }).returning();
  period = await resolvePeriodYears(db, row!);
});

beforeEach(async () => {
  await db.delete(evidenceLinkTable);
  await db.delete(fileTable);
  await db.delete(mhsAsalTahunTable);
  await db.delete(mhsAsalTable);
});

afterAll(async () => {
  await db.delete(evidenceLinkTable);
  await db.delete(fileTable);
  await clearEntryTables();
});

async function uploadFile(name: string): Promise<string> {
  const [file] = await db
    .insert(fileTable)
    .values({ prodiId, storageKey: `test/${name}`, originalName: name, mime: 'application/pdf', sizeBytes: 100, sha256: name, uploadedBy: USER_ID })
    .returning({ id: fileTable.id });
  return file!.id;
}

describe('compileTable2a2AsalMahasiswa', () => {
  it('prints a category with exactly one entry and no Rincian as a flat row, in category order', async () => {
    const [afirmasi] = await db.insert(mhsAsalTable).values({ prodiId, kategori: 'afirmasi', status: 'verified' }).returning({ id: mhsAsalTable.id });
    const [kotaSama] = await db.insert(mhsAsalTable).values({ prodiId, kategori: 'kota_sama', status: 'verified' }).returning({ id: mhsAsalTable.id });

    await db.insert(mhsAsalTahunTable).values([
      { mhsAsalId: kotaSama!.id, academicYearId: period.ts.id, jumlah: 30 },
      { mhsAsalId: afirmasi!.id, academicYearId: period.ts.id, jumlah: 2 },
    ]);

    const model = await compileTable2a2AsalMahasiswa(db, { prodiId, period, mode: 'export' });

    expect(model.code).toBe('2.A.2');
    expect(model.title).toBe('Tabel 2.A.2 Keragaman Asal Mahasiswa');
    expect(model.header).toEqual([[{ label: 'Asal Mahasiswa' }, { label: 'TS-2' }, { label: 'TS-1' }, { label: 'TS' }, { label: 'Link Bukti' }]]);
    expect(model.columnCount).toBe(5);
    expect(model.rows).toEqual([
      {
        variant: 'data',
        entry: { entityType: 'mhs_asal', id: kotaSama!.id, status: 'verified' },
        cells: [
          { v: 'Kota/Kab sama dengan PS', kind: 'text', align: 'left', indent: false },
          { v: null, kind: 'int', align: 'right' },
          { v: null, kind: 'int', align: 'right' },
          { v: 30, kind: 'int', align: 'right' },
          { v: null, kind: 'evidence', align: 'left' },
        ],
      },
      {
        variant: 'data',
        entry: { entityType: 'mhs_asal', id: afirmasi!.id, status: 'verified' },
        cells: [
          { v: 'Afirmasi', kind: 'text', align: 'left', indent: false },
          { v: null, kind: 'int', align: 'right' },
          { v: null, kind: 'int', align: 'right' },
          { v: 2, kind: 'int', align: 'right' },
          { v: null, kind: 'evidence', align: 'left' },
        ],
      },
    ]);
    expect(model.footer).toEqual([{ label: 'Jumlah', labelColSpan: 1, cells: [{ v: null, kind: 'int', align: 'right', bold: true }, { v: null, kind: 'int', align: 'right', bold: true }, { v: 32, kind: 'int', align: 'right', bold: true }, { v: null, kind: 'text', align: 'left' }] }]);
  });

  it('groups a category with Rincian under a full-width group row, Rincian rows indented and sorted alphabetically', async () => {
    const [surabaya] = await db.insert(mhsAsalTable).values({ prodiId, kategori: 'kota_lain', rincian: 'Surabaya', status: 'verified' }).returning({ id: mhsAsalTable.id });
    const [bandung] = await db.insert(mhsAsalTable).values({ prodiId, kategori: 'kota_lain', rincian: 'Bandung', status: 'verified' }).returning({ id: mhsAsalTable.id });
    const fileId = await uploadFile('bukti-bandung.pdf');
    await db.insert(evidenceLinkTable).values({ fileId, entityType: 'mhs_asal', entityId: bandung!.id, slot: 'bukti', createdBy: USER_ID });

    const model = await compileTable2a2AsalMahasiswa(db, { prodiId, period, mode: 'export' });

    expect(model.rows[0]).toEqual({ variant: 'group', cells: [{ v: 'Kota/Kabupaten Lain', kind: 'text', align: 'left', colSpan: 5 }] });
    expect(model.rows[1]).toMatchObject({ entry: { id: bandung!.id } });
    expect(model.rows[1]!.cells[0]).toMatchObject({ v: 'Bandung', indent: true });
    expect(model.rows[2]).toMatchObject({ entry: { id: surabaya!.id } });
    expect(model.rows[2]!.cells[0]).toMatchObject({ v: 'Surabaya', indent: true });
    expect(model.rows[1]!.cells[4]).toEqual({ v: 'bukti-bandung.pdf', kind: 'evidence', align: 'left', evidence: [{ fileId, name: 'bukti-bandung.pdf' }] });
  });

  it('excludes a submitted row in export mode and includes it in preview mode', async () => {
    await db.insert(mhsAsalTable).values({ prodiId, kategori: 'negara_lain', status: 'submitted' });

    expect((await compileTable2a2AsalMahasiswa(db, { prodiId, period, mode: 'export' })).rows).toEqual([]);
    expect((await compileTable2a2AsalMahasiswa(db, { prodiId, period, mode: 'preview' })).rows).toHaveLength(1);
  });

  it('never shows a draft row in either mode, and leaves out a category with no live entry', async () => {
    await db.insert(mhsAsalTable).values({ prodiId, kategori: 'provinsi_lain', status: 'draft' });

    const model = await compileTable2a2AsalMahasiswa(db, { prodiId, period, mode: 'preview' });
    expect(model.rows).toEqual([]);
  });

  it('sums only verified rows into the footer, leaving the Link Bukti footer cell blank', async () => {
    const [verified] = await db.insert(mhsAsalTable).values({ prodiId, kategori: 'kota_sama', status: 'verified' }).returning({ id: mhsAsalTable.id });
    await db.insert(mhsAsalTable).values({ prodiId, kategori: 'afirmasi', status: 'submitted' }).returning({ id: mhsAsalTable.id });
    await db.insert(mhsAsalTahunTable).values({ mhsAsalId: verified!.id, academicYearId: period.ts2.id, jumlah: 7 });

    const model = await compileTable2a2AsalMahasiswa(db, { prodiId, period, mode: 'preview' });

    expect(model.footer[0]!.cells).toEqual([{ v: 7, kind: 'int', align: 'right', bold: true }, { v: null, kind: 'int', align: 'right', bold: true }, { v: null, kind: 'int', align: 'right', bold: true }, { v: null, kind: 'text', align: 'left' }]);
  });
});
