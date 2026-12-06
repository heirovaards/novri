import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { ResolvedPeriod } from '@shared/types/period.type';
import { getTestDb } from '../../../../../tests/helpers/get-test-db';
import { clearEntryTables } from '../../../../../tests/helpers/clear-entry-tables';
import { createTestUserRow } from '../../../../../tests/helpers/create-test-user-row';
import { seedAcademicYears } from '../../../db/seed/seed-academic-years';
import { seedOrganisation } from '../../../db/seed/seed-organisation';
import { seedReferenceLists } from '../../../db/seed/seed-reference-lists';
import { academicYearTable } from '../../../db/tables/academic-year.table';
import { dosenTable } from '../../../db/tables/dosen.table';
import { evidenceLinkTable } from '../../../db/tables/evidence-link.table';
import { fileTable } from '../../../db/tables/file.table';
import { lkpsPeriodTable } from '../../../db/tables/lkps-period.table';
import { mahasiswaTable } from '../../../db/tables/mahasiswa.table';
import { periodAttachmentTable } from '../../../db/tables/period-attachment.table';
import { prodiTable } from '../../../db/tables/prodi.table';
import { refOptionTable } from '../../../db/tables/ref-option.table';
import { resolvePeriodYears } from '../../../features/period/lib/resolve-period-years';
import { tridharmaDanaTable } from '../../../db/tables/tridharma-dana.table';
import { tridharmaDosenTable } from '../../../db/tables/tridharma-dosen.table';
import { tridharmaMahasiswaTable } from '../../../db/tables/tridharma-mahasiswa.table';
import { tridharmaTable } from '../../../db/tables/tridharma.table';
import { compileTridharmaTable } from './compile-tridharma-table';

const LABELS = {
  code: '3.A.2',
  roadmapKind: 'roadmap_penelitian' as const,
  dtprColumnLabel: 'Nama DTPR (Ketua)',
  judulColumnLabel: 'Judul Penelitian',
  jenisHibahColumnLabel: 'Jenis Hibah Penelitian',
  sumberColumnLabel: 'Sumber',
  jumlahJenisHibahFooterLabel: 'Jumlah Jenis Hibah',
  jumlahRowsFooterLabel: 'Jumlah Penelitian',
};

const db = getTestDb();
const USER_ID = 'tridharma-cmp';
let prodiId: string;
let dosenId: string;
let jenisHibahId: string;
let period: ResolvedPeriod;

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
  const [jenis] = await db.select({ id: refOptionTable.id }).from(refOptionTable).where(eq(refOptionTable.type, 'jenis_hibah')).orderBy(refOptionTable.sort).limit(1);
  jenisHibahId = jenis!.id;
  await createTestUserRow({ id: USER_ID, email: `${USER_ID}@test.local`, name: 'Tridharma Compiler' });

  const [tsYear] = await db.select().from(academicYearTable).where(eq(academicYearTable.startYear, 2025)).limit(1);
  await clearEntryTables();
  const [periodRow] = await db.insert(lkpsPeriodTable).values({ prodiId, tsYearId: tsYear!.id, status: 'open', createdBy: USER_ID }).returning();
  period = await resolvePeriodYears(db, periodRow!);

  const [dosen] = await db.insert(dosenTable).values({ prodiId, nidn: '0401019050', nama: 'Dr. Tridharma' }).returning({ id: dosenTable.id });
  dosenId = dosen!.id;
});

beforeEach(async () => {
  await db.delete(evidenceLinkTable);
  await db.delete(periodAttachmentTable);
  await db.delete(fileTable);
  await db.delete(tridharmaDanaTable);
  await db.delete(tridharmaMahasiswaTable);
  await db.delete(tridharmaDosenTable);
  await db.delete(tridharmaTable);
  await db.delete(mahasiswaTable);
});

afterAll(async () => {
  await db.delete(evidenceLinkTable);
  await db.delete(periodAttachmentTable);
  await db.delete(fileTable);
  await db.delete(mahasiswaTable);
  await clearEntryTables();
  await db.delete(dosenTable);
});

describe('compileTridharmaTable', () => {
  it('compiles a funded row with Ketua, Mahasiswa, Jenis Hibah, Pendanaan and evidence, and sums the footers', async () => {
    const [row] = await db.insert(tridharmaTable).values({ prodiId, kind: 'penelitian', judul: 'Penelitian A', jenisHibahId, sumberLingkup: 'N', durasiTahun: 2, status: 'verified' }).returning({ id: tridharmaTable.id });
    await db.insert(tridharmaDosenTable).values({ tridharmaId: row!.id, dosenId, peran: 'ketua' });
    const [mhs1] = await db.insert(mahasiswaTable).values({ prodiId, nim: '2101001', nama: 'Mhs Satu', angkatanYearId: period.ts.id, jalur: 'reguler', status: 'aktif' }).returning({ id: mahasiswaTable.id });
    const [mhs2] = await db.insert(mahasiswaTable).values({ prodiId, nim: '2101002', nama: 'Mhs Dua', angkatanYearId: period.ts.id, jalur: 'reguler', status: 'aktif' }).returning({ id: mahasiswaTable.id });
    await db.insert(tridharmaMahasiswaTable).values([
      { tridharmaId: row!.id, mahasiswaId: mhs1!.id },
      { tridharmaId: row!.id, mahasiswaId: mhs2!.id },
    ]);
    await db.insert(tridharmaDanaTable).values([
      { tridharmaId: row!.id, academicYearId: period.ts2.id, amountRp: 10_000_000 },
      { tridharmaId: row!.id, academicYearId: period.ts.id, amountRp: 20_000_000 },
    ]);
    const fileId = await uploadFile('bukti-penelitian-a.pdf');
    await db.insert(evidenceLinkTable).values({ fileId, entityType: 'tridharma', entityId: row!.id, slot: 'bukti', createdBy: USER_ID });

    const model = await compileTridharmaTable(db, { prodiId, period, mode: 'export' }, 'penelitian', LABELS);

    expect(model.code).toBe('3.A.2');
    expect(model.preamble).toEqual([{ label: 'Roadmap', cell: { v: 'Belum diunggah', kind: 'text', align: 'left' } }]);
    expect(model.columnCount).toBe(11);
    expect(model.rows).toEqual([
      {
        variant: 'data',
        entry: { entityType: 'tridharma', id: row!.id, status: 'verified' },
        cells: [
          { v: 1, kind: 'int', align: 'center' },
          { v: 'Dr. Tridharma', kind: 'text', align: 'left' },
          { v: 'Penelitian A', kind: 'text', align: 'left' },
          { v: 2, kind: 'int', align: 'right' },
          { v: 'Hibah Internal PT', kind: 'text', align: 'left' },
          { v: 'N', kind: 'text', align: 'center' },
          { v: 2, kind: 'int', align: 'right' },
          { v: 10_000_000, kind: 'money_juta', align: 'right' },
          { v: null, kind: 'money_juta', align: 'right' },
          { v: 20_000_000, kind: 'money_juta', align: 'right' },
          { v: 'bukti-penelitian-a.pdf', kind: 'evidence', align: 'left', evidence: [{ fileId, name: 'bukti-penelitian-a.pdf' }] },
        ],
      },
    ]);
    expect(model.footer[0]).toEqual({
      label: 'Jumlah Dana',
      labelColSpan: 7,
      cells: [
        { v: 10_000_000, kind: 'money_juta', align: 'right', bold: true },
        { v: null, kind: 'money_juta', align: 'right', bold: true },
        { v: 20_000_000, kind: 'money_juta', align: 'right', bold: true },
        { v: null, kind: 'text', align: 'left' },
      ],
    });
    expect(model.footer[1]).toEqual({ label: 'Jumlah Jenis Hibah', labelColSpan: 10, cells: [{ v: 1, kind: 'int', align: 'right', bold: true }] });
    expect(model.footer[2]).toEqual({ label: 'Jumlah Penelitian', labelColSpan: 10, cells: [{ v: 1, kind: 'int', align: 'right', bold: true }] });
    expect(model.notes).toEqual(['L: Lokal/Wilayah, N: Nasional, I : Internasional']);
  });

  it('excludes a row with no funding entered at all', async () => {
    const [row] = await db.insert(tridharmaTable).values({ prodiId, kind: 'penelitian', judul: 'Belum Didanai', jenisHibahId, sumberLingkup: 'L', durasiTahun: 1, status: 'verified' }).returning({ id: tridharmaTable.id });
    await db.insert(tridharmaDosenTable).values({ tridharmaId: row!.id, dosenId, peran: 'ketua' });

    const model = await compileTridharmaTable(db, { prodiId, period, mode: 'export' }, 'penelitian', LABELS);
    expect(model.rows).toEqual([]);
  });

  it('never mixes kind: a PkM row never appears in the Penelitian compile', async () => {
    const [row] = await db.insert(tridharmaTable).values({ prodiId, kind: 'pkm', judul: 'PkM A', jenisHibahId, sumberLingkup: 'L', durasiTahun: 1, status: 'verified' }).returning({ id: tridharmaTable.id });
    await db.insert(tridharmaDosenTable).values({ tridharmaId: row!.id, dosenId, peran: 'ketua' });
    await db.insert(tridharmaDanaTable).values({ tridharmaId: row!.id, academicYearId: period.ts.id, amountRp: 1_000_000 });

    const model = await compileTridharmaTable(db, { prodiId, period, mode: 'export' }, 'penelitian', LABELS);
    expect(model.rows).toEqual([]);
  });

  it('shows the Roadmap preamble cell once the period attachment is uploaded', async () => {
    const fileId = await uploadFile('roadmap-penelitian.pdf');
    await db.insert(periodAttachmentTable).values({ periodId: period.id, kind: 'roadmap_penelitian', fileId, createdBy: USER_ID });

    const model = await compileTridharmaTable(db, { prodiId, period, mode: 'export' }, 'penelitian', LABELS);
    expect(model.preamble).toEqual([{ label: 'Roadmap', cell: { v: 'roadmap-penelitian.pdf', kind: 'evidence', align: 'left', evidence: [{ fileId, name: 'roadmap-penelitian.pdf' }] } }]);
  });

  // PRD §8.28 (4.A.2) swaps the two count footers vs §8.22 (3.A.2): row count before distinct
  // Jenis Hibah count, not after. `footerOrder: 'rowsFirst'` is Phase 13's own addition — the
  // test above (no `footerOrder` in `LABELS`) pins that 3.A.2's own order is unaffected by it.
  it("puts the row count before the Jenis Hibah count when footerOrder is 'rowsFirst' (PRD §8.28)", async () => {
    const [row] = await db.insert(tridharmaTable).values({ prodiId, kind: 'pkm', judul: 'PkM A', jenisHibahId, sumberLingkup: 'L', durasiTahun: 1, status: 'verified' }).returning({ id: tridharmaTable.id });
    await db.insert(tridharmaDosenTable).values({ tridharmaId: row!.id, dosenId, peran: 'ketua' });
    await db.insert(tridharmaDanaTable).values({ tridharmaId: row!.id, academicYearId: period.ts.id, amountRp: 5_000_000 });

    const model = await compileTridharmaTable(db, { prodiId, period, mode: 'export' }, 'pkm', { ...LABELS, code: '4.A.2', roadmapKind: 'roadmap_pkm', footerOrder: 'rowsFirst' });

    expect(model.footer[1]).toEqual({ label: 'Jumlah Penelitian', labelColSpan: 10, cells: [{ v: 1, kind: 'int', align: 'right', bold: true }] });
    expect(model.footer[2]).toEqual({ label: 'Jumlah Jenis Hibah', labelColSpan: 10, cells: [{ v: 1, kind: 'int', align: 'right', bold: true }] });
  });
});
