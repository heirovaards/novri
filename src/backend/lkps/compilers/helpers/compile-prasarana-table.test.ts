import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { ResolvedPeriod } from '@shared/types/period.type';
import { getTestDb } from '../../../../../tests/helpers/get-test-db';
import { clearEntryTables } from '../../../../../tests/helpers/clear-entry-tables';
import { createTestUserRow } from '../../../../../tests/helpers/create-test-user-row';
import { seedAcademicYears } from '../../../db/seed/seed-academic-years';
import { seedOrganisation } from '../../../db/seed/seed-organisation';
import { academicYearTable } from '../../../db/tables/academic-year.table';
import { evidenceLinkTable } from '../../../db/tables/evidence-link.table';
import { fileTable } from '../../../db/tables/file.table';
import { lkpsPeriodTable } from '../../../db/tables/lkps-period.table';
import { prasaranaTable } from '../../../db/tables/prasarana.table';
import { prodiTable } from '../../../db/tables/prodi.table';
import { resolvePeriodYears } from '../../../features/period/lib/resolve-period-years';
import { compilePrasaranaTable } from './compile-prasarana-table';

const db = getTestDb();
const USER_ID = 'prasarana-compiler-cmp';
let prodiId: string;
let period: ResolvedPeriod;

beforeAll(async () => {
  await seedOrganisation(db);
  await seedAcademicYears(db);
  const [prodi] = await db.select({ id: prodiTable.id }).from(prodiTable).limit(1);
  prodiId = prodi!.id;
  await createTestUserRow({ id: USER_ID, email: `${USER_ID}@test.local`, name: 'Prasarana Compiler' });

  // Not the earliest year: `resolvePeriodYears` needs TS-1, TS-2 and TS-3 behind the anchor.
  const [tsYear] = await db.select().from(academicYearTable).where(eq(academicYearTable.startYear, 2025)).limit(1);
  await clearEntryTables();
  const [row] = await db.insert(lkpsPeriodTable).values({ prodiId, tsYearId: tsYear!.id, status: 'open', createdBy: USER_ID }).returning();
  period = await resolvePeriodYears(db, row!);
});

beforeEach(async () => {
  await db.delete(evidenceLinkTable);
  await db.delete(fileTable);
  await db.delete(prasaranaTable);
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

describe('compilePrasaranaTable', () => {
  it('compiles a Penelitian-ticked row, ordered Nama A–Z, with evidence', async () => {
    const [lab] = await db
      .insert(prasaranaTable)
      .values({ prodiId, nama: 'Lab Jaringan', dayaTampung: 20, luasM2: '45.5', kepemilikan: 'M', lisensi: 'L', perangkat: 'PC, switch, router', usePenelitian: true, status: 'verified' })
      .returning({ id: prasaranaTable.id });
    const [studio] = await db
      .insert(prasaranaTable)
      .values({ prodiId, nama: 'Studio Multimedia', dayaTampung: 10, luasM2: '30', kepemilikan: 'W', lisensi: 'P', perangkat: null, usePenelitian: true, usePkm: true, status: 'verified' })
      .returning({ id: prasaranaTable.id });
    // Not ticked for Penelitian — must not appear in the 3.A.1 model.
    await db.insert(prasaranaTable).values({ prodiId, nama: 'Ruang Dosen', usePendidikan: true, status: 'verified' });

    const fileId = await uploadFile('bukti-lab.pdf');
    await db.insert(evidenceLinkTable).values({ fileId, entityType: 'prasarana', entityId: lab!.id, slot: 'bukti', createdBy: USER_ID });

    const model = await compilePrasaranaTable(db, { prodiId, period, mode: 'export' }, 'penelitian');

    expect(model).toEqual({
      code: '3.A.1',
      title: 'Tabel 3.A.1 Sarana dan Prasarana Penelitian',
      header: [[{ label: 'Nama Prasarana' }, { label: 'Daya Tampung' }, { label: 'Luas Ruang (m²)' }, { label: 'M/W' }, { label: 'L/P/T' }, { label: 'Perangkat' }, { label: 'Link Bukti' }]],
      columnCount: 7,
      rows: [
        {
          variant: 'data',
          entry: { entityType: 'prasarana', id: lab!.id, status: 'verified' },
          cells: [
            { v: 'Lab Jaringan', kind: 'text', align: 'left' },
            { v: 20, kind: 'int', align: 'right' },
            { v: 45.5, kind: 'dec', align: 'right' },
            { v: 'M', kind: 'text', align: 'center' },
            { v: 'L', kind: 'text', align: 'center' },
            { v: 'PC, switch, router', kind: 'text', align: 'left' },
            { v: 'bukti-lab.pdf', kind: 'evidence', align: 'left', evidence: [{ fileId, name: 'bukti-lab.pdf' }] },
          ],
        },
        {
          variant: 'data',
          entry: { entityType: 'prasarana', id: studio!.id, status: 'verified' },
          cells: [
            { v: 'Studio Multimedia', kind: 'text', align: 'left' },
            { v: 10, kind: 'int', align: 'right' },
            { v: 30, kind: 'dec', align: 'right' },
            { v: 'W', kind: 'text', align: 'center' },
            { v: 'P', kind: 'text', align: 'center' },
            { v: null, kind: 'text', align: 'left' },
            { v: null, kind: 'evidence', align: 'left' },
          ],
        },
      ],
      footer: [],
      notes: ['Prasarana diisi nama laboratorium.', 'Perangkat yang dimiliki diisi perangkat keras, perangkat lunak, bandwidth, device, tool dan lain-lain.'],
    });
  });

  it('excludes a submitted row in export mode and includes it in preview mode', async () => {
    const [submitted] = await db.insert(prasaranaTable).values({ prodiId, nama: 'Lab Belum Verifikasi', usePenelitian: true, status: 'submitted' }).returning({ id: prasaranaTable.id });

    const exported = await compilePrasaranaTable(db, { prodiId, period, mode: 'export' }, 'penelitian');
    expect(exported.rows).toEqual([]);

    const previewed = await compilePrasaranaTable(db, { prodiId, period, mode: 'preview' }, 'penelitian');
    expect(previewed.rows).toHaveLength(1);
    expect(previewed.rows[0]!.entry).toEqual({ entityType: 'prasarana', id: submitted!.id, status: 'submitted' });
  });

  it('never shows a draft row in either mode', async () => {
    await db.insert(prasaranaTable).values({ prodiId, nama: 'Lab Draf', usePenelitian: true, status: 'draft' });

    expect((await compilePrasaranaTable(db, { prodiId, period, mode: 'preview' }, 'penelitian')).rows).toEqual([]);
  });

  it("compiles a Pendidikan-ticked row as 5.2, with Phase 14's own notes", async () => {
    await db.insert(prasaranaTable).values({ prodiId, nama: 'Ruang Kelas A', dayaTampung: 40, usePendidikan: true, status: 'verified' });
    // Not ticked for Pendidikan — must not appear in the 5.2 model.
    await db.insert(prasaranaTable).values({ prodiId, nama: 'Lab Penelitian', usePenelitian: true, status: 'verified' });

    const model = await compilePrasaranaTable(db, { prodiId, period, mode: 'export' }, 'pendidikan');

    expect(model.code).toBe('5.2');
    expect(model.title).toBe('Tabel 5.2 Sarana dan Prasarana Pendidikan');
    expect(model.rows).toHaveLength(1);
    expect(model.rows[0]!.cells[0]).toEqual({ v: 'Ruang Kelas A', kind: 'text', align: 'left' });
    expect(model.notes).toEqual([
      'Prasarana diisi prasarana untuk pembelajaran, misal: ruang kelas, nama laboratorium, ruang perpustakaan/ruang baca, dsb.',
      'Perangkat yang dimiliki diisi perangkat keras, perangkat lunak, bandwidth, device, tool dan bahan pustaka, dll.',
    ]);
  });
});
