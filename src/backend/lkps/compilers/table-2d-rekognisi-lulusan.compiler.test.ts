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
import { lkpsPeriodTable } from '../../db/tables/lkps-period.table';
import { lulusanTable } from '../../db/tables/lulusan.table';
import { prodiTable } from '../../db/tables/prodi.table';
import { refOptionTable } from '../../db/tables/ref-option.table';
import { rekognisiTable } from '../../db/tables/rekognisi.table';
import { rekognisiTahunTable } from '../../db/tables/rekognisi-tahun.table';
import { resolvePeriodYears } from '../../features/period/lib/resolve-period-years';
import { compileTable2dRekognisiLulusan } from './table-2d-rekognisi-lulusan.compiler';

const db = getTestDb();
const USER_ID = 'rekognisi-compiler-cmp';
let prodiId: string;
let period: ResolvedPeriod;
let sumberRekognisi: Map<string, string>;

const baseLulusanRow = { jumlahTerlacak: 0, rataTungguBulan: null, infokom: 0, nonInfokom: 0, multinasional: 0, nasional: 0, wirausaha: 0 };

beforeAll(async () => {
  await seedOrganisation(db);
  await seedAcademicYears(db);
  await seedReferenceLists(db);
  const [prodi] = await db.select({ id: prodiTable.id }).from(prodiTable).limit(1);
  prodiId = prodi!.id;
  const options = await db.select({ id: refOptionTable.id, label: refOptionTable.label }).from(refOptionTable).where(eq(refOptionTable.type, 'sumber_rekognisi'));
  sumberRekognisi = new Map(options.map((option) => [option.label, option.id]));
  await createTestUserRow({ id: USER_ID, email: `${USER_ID}@test.local`, name: 'Rekognisi Compiler' });

  // Not the earliest year: `resolvePeriodYears` needs TS-1, TS-2 and TS-3 behind the anchor.
  const [tsYear] = await db.select().from(academicYearTable).where(eq(academicYearTable.startYear, 2025)).limit(1);
  await clearEntryTables();
  const [row] = await db.insert(lkpsPeriodTable).values({ prodiId, tsYearId: tsYear!.id, status: 'open', createdBy: USER_ID }).returning();
  period = await resolvePeriodYears(db, row!);
});

beforeEach(async () => {
  await db.delete(evidenceLinkTable);
  await db.delete(fileTable);
  await db.delete(rekognisiTahunTable);
  await db.delete(rekognisiTable);
  await db.delete(lulusanTable);
});

afterAll(async () => {
  await db.delete(evidenceLinkTable);
  await db.delete(fileTable);
  await db.delete(lulusanTable);
  await clearEntryTables();
});

async function uploadFile(name: string): Promise<string> {
  const [file] = await db
    .insert(fileTable)
    .values({ prodiId, storageKey: `test/${name}`, originalName: name, mime: 'application/pdf', sizeBytes: 100, sha256: name, uploadedBy: USER_ID })
    .returning({ id: fileTable.id });
  return file!.id;
}

describe('compileTable2dRekognisiLulusan', () => {
  it('orders reference rows by ref_option.sort, custom rows alphabetically, and Jenis Pengakuan A-Z within the same Sumber, with years and evidence', async () => {
    const sumberId = sumberRekognisi.get('Masyarakat')!;
    const [refZ] = await db.insert(rekognisiTable).values({ prodiId, sumberId, jenisPengakuan: 'Zebra Award', status: 'verified' }).returning({ id: rekognisiTable.id });
    const [refA] = await db.insert(rekognisiTable).values({ prodiId, sumberId, jenisPengakuan: 'Alpha Award', status: 'verified' }).returning({ id: rekognisiTable.id });
    const [customB] = await db.insert(rekognisiTable).values({ prodiId, sumberCustom: 'Komunitas B', jenisPengakuan: 'Penghargaan', status: 'verified' }).returning({ id: rekognisiTable.id });
    const [customA] = await db.insert(rekognisiTable).values({ prodiId, sumberCustom: 'Komunitas A', jenisPengakuan: 'Penghargaan', status: 'verified' }).returning({ id: rekognisiTable.id });

    await db.insert(rekognisiTahunTable).values([
      { rekognisiId: refA!.id, academicYearId: period.ts2.id, jumlah: 2 },
      { rekognisiId: refA!.id, academicYearId: period.ts.id, jumlah: 5 },
    ]);
    const fileId = await uploadFile('bukti-alpha.pdf');
    await db.insert(evidenceLinkTable).values({ fileId, entityType: 'rekognisi', entityId: refA!.id, slot: 'bukti', createdBy: USER_ID });

    const model = await compileTable2dRekognisiLulusan(db, { prodiId, period, mode: 'export' });

    expect(model.code).toBe('2.D');
    expect(model.title).toBe('Tabel 2.D Rekognisi dan Apresiasi Kompetensi Lulusan');
    expect(model.header).toEqual([
      [{ label: 'Sumber Rekognisi', rowSpan: 2 }, { label: 'Jenis Pengakuan Lulusan (Rekognisi)', rowSpan: 2 }, { label: 'Tahun Akademik', colSpan: 3 }, { label: 'Link Bukti', rowSpan: 2 }],
      [{ label: 'TS-2' }, { label: 'TS-1' }, { label: 'TS' }],
    ]);
    expect(model.columnCount).toBe(6);
    expect(model.rows.map((row) => row.entry?.id)).toEqual([refA!.id, refZ!.id, customA!.id, customB!.id]);
    expect(model.rows[0]).toEqual({
      variant: 'data',
      entry: { entityType: 'rekognisi', id: refA!.id, status: 'verified' },
      cells: [
        { v: 'Masyarakat', kind: 'text', align: 'left' },
        { v: 'Alpha Award', kind: 'text', align: 'left' },
        { v: 2, kind: 'int', align: 'right' },
        { v: null, kind: 'int', align: 'right' },
        { v: 5, kind: 'int', align: 'right' },
        { v: 'bukti-alpha.pdf', kind: 'evidence', align: 'left', evidence: [{ fileId, name: 'bukti-alpha.pdf' }] },
      ],
    });
    expect(model.rows[2]!.cells[0]).toMatchObject({ v: 'Komunitas A' });
    expect(model.rows[2]!.cells[1]).toMatchObject({ v: 'Penghargaan' });
  });

  it('excludes a submitted row in export mode and includes it in preview mode', async () => {
    await db.insert(rekognisiTable).values({ prodiId, sumberCustom: 'Komunitas Lain', jenisPengakuan: 'Penghargaan', status: 'submitted' });

    expect((await compileTable2dRekognisiLulusan(db, { prodiId, period, mode: 'export' })).rows).toEqual([]);
    expect((await compileTable2dRekognisiLulusan(db, { prodiId, period, mode: 'preview' })).rows).toHaveLength(1);
  });

  it('never shows a draft row in either mode', async () => {
    await db.insert(rekognisiTable).values({ prodiId, sumberCustom: 'Belum diajukan', jenisPengakuan: 'Penghargaan', status: 'draft' });

    expect((await compileTable2dRekognisiLulusan(db, { prodiId, period, mode: 'preview' })).rows).toEqual([]);
  });

  it('sums Jumlah Rekognisi from verified rows only, reads Jumlah Lulusan from Data Lulusan, and computes Persentase', async () => {
    const [verified] = await db.insert(rekognisiTable).values({ prodiId, sumberCustom: 'Komunitas A', jenisPengakuan: 'Penghargaan', status: 'verified' }).returning({ id: rekognisiTable.id });
    await db.insert(rekognisiTable).values({ prodiId, sumberCustom: 'Komunitas B', jenisPengakuan: 'Penghargaan', status: 'submitted' });
    await db.insert(rekognisiTahunTable).values({ rekognisiId: verified!.id, academicYearId: period.ts.id, jumlah: 10 });
    await db.insert(lulusanTable).values({ prodiId, academicYearId: period.ts.id, status: 'verified', jumlahLulusan: 40, ...baseLulusanRow });

    const model = await compileTable2dRekognisiLulusan(db, { prodiId, period, mode: 'preview' });

    expect(model.footer).toEqual([
      { label: 'Jumlah Rekognisi', labelColSpan: 2, cells: [{ v: null, kind: 'int', align: 'right', bold: true }, { v: null, kind: 'int', align: 'right', bold: true }, { v: 10, kind: 'int', align: 'right', bold: true }, { v: null, kind: 'text', align: 'left' }] },
      { label: 'Jumlah Lulusan', labelColSpan: 2, cells: [{ v: null, kind: 'int', align: 'right', bold: true }, { v: null, kind: 'int', align: 'right', bold: true }, { v: 40, kind: 'int', align: 'right', bold: true }, { v: null, kind: 'text', align: 'left' }] },
      { label: 'Persentase', labelColSpan: 2, cells: [{ v: null, kind: 'percent', align: 'right', bold: true }, { v: null, kind: 'percent', align: 'right', bold: true }, { v: 25, kind: 'percent', align: 'right', bold: true }, { v: null, kind: 'text', align: 'left' }] },
    ]);
  });

  it('renders "Jumlah Lulusan" and "Persentase" as "—" (null) when Data Lulusan is 0 or missing, while Jumlah Rekognisi still prints the real sum', async () => {
    const [verifiedTs] = await db.insert(rekognisiTable).values({ prodiId, sumberCustom: 'Komunitas A', jenisPengakuan: 'Penghargaan', status: 'verified' }).returning({ id: rekognisiTable.id });
    await db.insert(rekognisiTahunTable).values([
      { rekognisiId: verifiedTs!.id, academicYearId: period.ts2.id, jumlah: 3 },
      { rekognisiId: verifiedTs!.id, academicYearId: period.ts.id, jumlah: 6 },
    ]);
    // TS-2: a verified Data Lulusan row reporting zero graduates (a real, present zero divisor).
    await db.insert(lulusanTable).values({ prodiId, academicYearId: period.ts2.id, status: 'verified', jumlahLulusan: 0, ...baseLulusanRow });
    // TS: no Data Lulusan row at all (a missing divisor). TS-1: neither rekognisi nor lulusan data.

    const model = await compileTable2dRekognisiLulusan(db, { prodiId, period, mode: 'export' });

    expect(model.footer[0]!.cells).toEqual([{ v: 3, kind: 'int', align: 'right', bold: true }, { v: null, kind: 'int', align: 'right', bold: true }, { v: 6, kind: 'int', align: 'right', bold: true }, { v: null, kind: 'text', align: 'left' }]);
    expect(model.footer[1]!.cells).toEqual([{ v: 0, kind: 'int', align: 'right', bold: true }, { v: null, kind: 'int', align: 'right', bold: true }, { v: null, kind: 'int', align: 'right', bold: true }, { v: null, kind: 'text', align: 'left' }]);
    expect(model.footer[2]!.cells).toEqual([{ v: null, kind: 'percent', align: 'right', bold: true }, { v: null, kind: 'percent', align: 'right', bold: true }, { v: null, kind: 'percent', align: 'right', bold: true }, { v: null, kind: 'text', align: 'left' }]);
  });
});
