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
import { danaTable } from '../../../db/tables/dana.table';
import { danaTahunTable } from '../../../db/tables/dana-tahun.table';
import { evidenceLinkTable } from '../../../db/tables/evidence-link.table';
import { fileTable } from '../../../db/tables/file.table';
import { lkpsPeriodTable } from '../../../db/tables/lkps-period.table';
import { prodiTable } from '../../../db/tables/prodi.table';
import { refOptionTable } from '../../../db/tables/ref-option.table';
import { resolvePeriodYears } from '../../../features/period/lib/resolve-period-years';
import { compileDanaTable } from './compile-dana-table';

const db = getTestDb();
const USER_ID = 'dana-compiler-cmp';
let prodiId: string;
let sumberDana: Map<string, string>;
let period: ResolvedPeriod;

beforeAll(async () => {
  await seedOrganisation(db);
  await seedAcademicYears(db);
  await seedReferenceLists(db);
  const [prodi] = await db.select({ id: prodiTable.id }).from(prodiTable).limit(1);
  prodiId = prodi!.id;
  const options = await db.select({ id: refOptionTable.id, label: refOptionTable.label }).from(refOptionTable).where(eq(refOptionTable.type, 'sumber_dana'));
  sumberDana = new Map(options.map((option) => [option.label, option.id]));
  await createTestUserRow({ id: USER_ID, email: `${USER_ID}@test.local`, name: 'Dana Compiler' });

  // Not the earliest year: `resolvePeriodYears` needs TS-1, TS-2 and TS-3 behind the anchor.
  const [tsYear] = await db.select().from(academicYearTable).where(eq(academicYearTable.startYear, 2025)).limit(1);
  await clearEntryTables();
  const [row] = await db.insert(lkpsPeriodTable).values({ prodiId, tsYearId: tsYear!.id, status: 'open', createdBy: USER_ID }).returning();
  period = await resolvePeriodYears(db, row!);
});

beforeEach(async () => {
  await db.delete(evidenceLinkTable);
  await db.delete(fileTable);
  await db.delete(danaTahunTable);
  await db.delete(danaTable);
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

describe('compileDanaTable', () => {
  it('compiles reference and custom rows in reference-list then alphabetical order, with years and evidence', async () => {
    const [refRow] = await db.insert(danaTable).values({ prodiId, kind: 'sumber', kategoriId: sumberDana.get('Hibah Pemerintah'), status: 'verified' }).returning({ id: danaTable.id });
    const [customB] = await db.insert(danaTable).values({ prodiId, kind: 'sumber', labelCustom: 'Beasiswa Alumni', status: 'verified' }).returning({ id: danaTable.id });
    const [customA] = await db.insert(danaTable).values({ prodiId, kind: 'sumber', labelCustom: 'Alumni Mandiri', status: 'verified' }).returning({ id: danaTable.id });

    await db.insert(danaTahunTable).values([
      { danaId: refRow!.id, academicYearId: period.ts2.id, amountRp: 10_000_000 },
      { danaId: refRow!.id, academicYearId: period.ts.id, amountRp: 20_000_000 },
    ]);

    const fileId = await uploadFile('bukti-hibah.pdf');
    await db.insert(evidenceLinkTable).values({ fileId, entityType: 'dana', entityId: refRow!.id, slot: 'bukti', createdBy: USER_ID });

    const model = await compileDanaTable(db, { prodiId, period, mode: 'export' }, 'sumber');

    expect(model).toEqual({
      code: '1.A.2',
      title: 'Tabel 1.A.2 Sumber Pendanaan UPPS/PS',
      header: [[{ label: 'Sumber Pendanaan' }, { label: 'TS-2' }, { label: 'TS-1' }, { label: 'TS' }, { label: 'Link Bukti' }]],
      columnCount: 5,
      rows: [
        {
          variant: 'data',
          entry: { entityType: 'dana', id: refRow!.id, status: 'verified' },
          cells: [
            { v: 'Hibah Pemerintah', kind: 'text', align: 'left' },
            { v: 10_000_000, kind: 'money_juta', align: 'right' },
            { v: null, kind: 'money_juta', align: 'right' },
            { v: 20_000_000, kind: 'money_juta', align: 'right' },
            { v: 'bukti-hibah.pdf', kind: 'evidence', align: 'left', evidence: [{ fileId, name: 'bukti-hibah.pdf' }] },
          ],
        },
        {
          variant: 'data',
          entry: { entityType: 'dana', id: customA!.id, status: 'verified' },
          cells: [
            { v: 'Alumni Mandiri', kind: 'text', align: 'left' },
            { v: null, kind: 'money_juta', align: 'right' },
            { v: null, kind: 'money_juta', align: 'right' },
            { v: null, kind: 'money_juta', align: 'right' },
            { v: null, kind: 'evidence', align: 'left' },
          ],
        },
        {
          variant: 'data',
          entry: { entityType: 'dana', id: customB!.id, status: 'verified' },
          cells: [
            { v: 'Beasiswa Alumni', kind: 'text', align: 'left' },
            { v: null, kind: 'money_juta', align: 'right' },
            { v: null, kind: 'money_juta', align: 'right' },
            { v: null, kind: 'money_juta', align: 'right' },
            { v: null, kind: 'evidence', align: 'left' },
          ],
        },
      ],
      footer: [],
      notes: ['Keterangan: Data ditulis dalam jutaan rupiah'],
    });
  });

  it('excludes a submitted row in export mode and includes it in preview mode', async () => {
    const [submitted] = await db.insert(danaTable).values({ prodiId, kind: 'penggunaan', labelCustom: 'Riset Internal', status: 'submitted' }).returning({ id: danaTable.id });

    const exported = await compileDanaTable(db, { prodiId, period, mode: 'export' }, 'penggunaan');
    expect(exported.rows).toEqual([]);

    const previewed = await compileDanaTable(db, { prodiId, period, mode: 'preview' }, 'penggunaan');
    expect(previewed.rows).toHaveLength(1);
    expect(previewed.rows[0]!.entry).toEqual({ entityType: 'dana', id: submitted!.id, status: 'submitted' });
  });

  it('never shows a draft row in either mode', async () => {
    await db.insert(danaTable).values({ prodiId, kind: 'sumber', labelCustom: 'Belum diajukan', status: 'draft' });

    expect((await compileDanaTable(db, { prodiId, period, mode: 'preview' }, 'sumber')).rows).toEqual([]);
  });
});
