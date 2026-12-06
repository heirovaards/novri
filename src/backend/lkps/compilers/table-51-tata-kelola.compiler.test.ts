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
import { prodiTable } from '../../db/tables/prodi.table';
import { refOptionTable } from '../../db/tables/ref-option.table';
import { tataKelolaTable } from '../../db/tables/tata-kelola.table';
import { resolvePeriodYears } from '../../features/period/lib/resolve-period-years';
import { compileTable51TataKelola } from './table-51-tata-kelola.compiler';

const db = getTestDb();
const USER_ID = 'tata-kelola-compiler-cmp';
let prodiId: string;
let period: ResolvedPeriod;
let periodId: string;
let jenisA: string;
let jenisB: string;

beforeAll(async () => {
  await seedOrganisation(db);
  await seedAcademicYears(db);
  await seedReferenceLists(db);
  const [prodi] = await db.select({ id: prodiTable.id }).from(prodiTable).limit(1);
  prodiId = prodi!.id;
  await createTestUserRow({ id: USER_ID, email: `${USER_ID}@test.local`, name: 'Tata Kelola Compiler' });

  const jenisRows = await db.select({ id: refOptionTable.id }).from(refOptionTable).where(eq(refOptionTable.type, 'jenis_tata_kelola')).orderBy(refOptionTable.sort).limit(2);
  jenisA = jenisRows[0]!.id;
  jenisB = jenisRows[1]!.id;

  // Not the earliest year: `resolvePeriodYears` needs TS-1, TS-2 and TS-3 behind the anchor.
  const [tsYear] = await db.select().from(academicYearTable).where(eq(academicYearTable.startYear, 2025)).limit(1);
  await clearEntryTables();
  const [row] = await db.insert(lkpsPeriodTable).values({ prodiId, tsYearId: tsYear!.id, status: 'open', createdBy: USER_ID }).returning();
  period = await resolvePeriodYears(db, row!);
  periodId = row!.id;
});

beforeEach(async () => {
  await db.delete(evidenceLinkTable);
  await db.delete(fileTable);
  await db.delete(tataKelolaTable);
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

describe('compileTable51TataKelola', () => {
  it('orders by ref_option.sort then Nama Sistem A-Z, with evidence, no footer', async () => {
    const [siakad] = await db
      .insert(tataKelolaTable)
      .values({ prodiId, periodId, jenisId: jenisA, namaSistem: 'SIAKAD', akses: 'internet', unitPengelola: 'UPT TIK', status: 'verified' })
      .returning({ id: tataKelolaTable.id });
    const [simak] = await db
      .insert(tataKelolaTable)
      .values({ prodiId, periodId, jenisId: jenisA, namaSistem: 'SIMAK', akses: 'lokal', unitPengelola: 'UPT TIK', status: 'verified' })
      .returning({ id: tataKelolaTable.id });
    const [custom] = await db
      .insert(tataKelolaTable)
      .values({ prodiId, periodId, jenisId: jenisB, namaSistem: 'Sistem Lain', akses: 'internet', unitPengelola: 'Prodi', status: 'verified' })
      .returning({ id: tataKelolaTable.id });

    const fileId = await uploadFile('bukti-siakad.pdf');
    await db.insert(evidenceLinkTable).values({ fileId, entityType: 'tata_kelola', entityId: siakad!.id, slot: 'bukti', createdBy: USER_ID });

    const model = await compileTable51TataKelola(db, { prodiId, period, mode: 'export' });

    expect(model.code).toBe('5.1');
    expect(model.title).toBe('Tabel 5.1 Sistem Tata Kelola');
    expect(model.header).toEqual([[{ label: 'No.' }, { label: 'Jenis Tata Kelola' }, { label: 'Nama Sistem Informasi' }, { label: 'Akses' }, { label: 'Unit Kerja/SDM Pengelola' }, { label: 'Link Bukti' }]]);
    expect(model.footer).toEqual([]);
    expect(model.rows.map((row) => row.entry?.id)).toEqual([siakad!.id, simak!.id, custom!.id]);

    expect(model.rows[0]!.cells).toEqual([
      { v: 1, kind: 'int', align: 'center' },
      { v: expect.any(String), kind: 'text', align: 'left' },
      { v: 'SIAKAD', kind: 'text', align: 'left' },
      { v: 'Internet', kind: 'text', align: 'center' },
      { v: 'UPT TIK', kind: 'text', align: 'left' },
      { v: 'bukti-siakad.pdf', kind: 'evidence', align: 'left', evidence: [{ fileId, name: 'bukti-siakad.pdf' }] },
    ]);
  });

  it('shows a custom Jenis label when no reference option was picked', async () => {
    await db.insert(tataKelolaTable).values({ prodiId, periodId, jenisCustom: 'Sistem Arsip Digital', namaSistem: 'Arsip', akses: 'lokal', unitPengelola: 'Prodi', status: 'verified' });

    const model = await compileTable51TataKelola(db, { prodiId, period, mode: 'export' });

    expect(model.rows[0]!.cells[1]).toEqual({ v: 'Sistem Arsip Digital', kind: 'text', align: 'left' });
  });

  it('excludes a submitted row in export mode and includes it in preview mode', async () => {
    const [submitted] = await db.insert(tataKelolaTable).values({ prodiId, periodId, jenisId: jenisA, namaSistem: 'Belum Verifikasi', status: 'submitted' }).returning({ id: tataKelolaTable.id });

    const exported = await compileTable51TataKelola(db, { prodiId, period, mode: 'export' });
    expect(exported.rows).toEqual([]);

    const previewed = await compileTable51TataKelola(db, { prodiId, period, mode: 'preview' });
    expect(previewed.rows).toHaveLength(1);
    expect(previewed.rows[0]!.entry).toEqual({ entityType: 'tata_kelola', id: submitted!.id, status: 'submitted' });
  });

  it('never shows a draft row in either mode', async () => {
    await db.insert(tataKelolaTable).values({ prodiId, periodId, jenisId: jenisA, namaSistem: 'Draf', status: 'draft' });

    expect((await compileTable51TataKelola(db, { prodiId, period, mode: 'preview' })).rows).toEqual([]);
  });
});
