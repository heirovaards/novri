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
import { hkiTable } from '../../../db/tables/hki.table';
import { lkpsPeriodTable } from '../../../db/tables/lkps-period.table';
import { prodiTable } from '../../../db/tables/prodi.table';
import { refOptionTable } from '../../../db/tables/ref-option.table';
import { resolvePeriodYears } from '../../../features/period/lib/resolve-period-years';
import { compileHkiTable } from './compile-hki-table';

const db = getTestDb();
const USER_ID = 'hki-cmp';
let prodiId: string;
let dosenId: string;
let jenisHkiId: string;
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
  const [jenis] = await db.select({ id: refOptionTable.id }).from(refOptionTable).where(eq(refOptionTable.type, 'jenis_hki')).orderBy(refOptionTable.sort).limit(1);
  jenisHkiId = jenis!.id;
  await createTestUserRow({ id: USER_ID, email: `${USER_ID}@test.local`, name: 'Hki Compiler' });

  const [tsYear] = await db.select().from(academicYearTable).where(eq(academicYearTable.startYear, 2025)).limit(1);
  await clearEntryTables();
  const [periodRow] = await db.insert(lkpsPeriodTable).values({ prodiId, tsYearId: tsYear!.id, status: 'open', createdBy: USER_ID }).returning();
  period = await resolvePeriodYears(db, periodRow!);

  const [dosen] = await db.insert(dosenTable).values({ prodiId, nidn: '0401019060', nama: 'Dr. Hki' }).returning({ id: dosenTable.id });
  dosenId = dosen!.id;
});

beforeEach(async () => {
  await db.delete(evidenceLinkTable);
  await db.delete(fileTable);
  await db.delete(hkiTable);
});

afterAll(async () => {
  await db.delete(evidenceLinkTable);
  await db.delete(fileTable);
  await clearEntryTables();
  await db.delete(dosenTable);
});

describe('compileHkiTable', () => {
  it('compiles a row with a check mark against its own Tahun Perolehan column, and counts the footer per year', async () => {
    const [row] = await db.insert(hkiTable).values({ prodiId, kind: 'penelitian', judul: 'HKI A', jenisId: jenisHkiId, dosenId, academicYearId: period.ts1.id, status: 'verified' }).returning({ id: hkiTable.id });
    const fileId = await uploadFile('bukti-hki-a.pdf');
    await db.insert(evidenceLinkTable).values({ fileId, entityType: 'hki', entityId: row!.id, slot: 'bukti', createdBy: USER_ID });

    const model = await compileHkiTable(db, { prodiId, period, mode: 'export' }, 'penelitian');

    expect(model.code).toBe('3.C.3');
    expect(model.columnCount).toBe(8);
    expect(model.rows).toEqual([
      {
        variant: 'data',
        entry: { entityType: 'hki', id: row!.id, status: 'verified' },
        cells: [
          { v: 1, kind: 'int', align: 'center' },
          { v: 'HKI A', kind: 'text', align: 'left' },
          { v: 'Hak Cipta', kind: 'text', align: 'left' },
          { v: 'Dr. Hki', kind: 'text', align: 'left' },
          { v: null, kind: 'check', align: 'center' },
          { v: '√', kind: 'check', align: 'center' },
          { v: null, kind: 'check', align: 'center' },
          { v: 'bukti-hki-a.pdf', kind: 'evidence', align: 'left', evidence: [{ fileId, name: 'bukti-hki-a.pdf' }] },
        ],
      },
    ]);
    expect(model.footer).toEqual([
      { label: 'Jumlah HKI', labelColSpan: 4, cells: [{ v: 0, kind: 'int', align: 'center', bold: true }, { v: 1, kind: 'int', align: 'center', bold: true }, { v: 0, kind: 'int', align: 'center', bold: true }, { v: null, kind: 'text', align: 'left' }] },
    ]);
  });

  it('never mixes kind', async () => {
    await db.insert(hkiTable).values({ prodiId, kind: 'pkm', judul: 'HKI PkM', jenisId: jenisHkiId, dosenId, academicYearId: period.ts.id, status: 'verified' });

    expect((await compileHkiTable(db, { prodiId, period, mode: 'export' }, 'penelitian')).rows).toEqual([]);
  });

  it('never shows a draft row', async () => {
    await db.insert(hkiTable).values({ prodiId, kind: 'penelitian', judul: 'HKI Draf', jenisId: jenisHkiId, dosenId, academicYearId: period.ts.id, status: 'draft' });

    expect((await compileHkiTable(db, { prodiId, period, mode: 'export' }, 'penelitian')).rows).toEqual([]);
  });

  it('orders by Tahun chronologically, not by the random academic_year_id', async () => {
    // academic_year.id is uuid().defaultRandom(), so a bare `asc(academicYearId)` would sort by
    // an unrelated random value rather than TS-2/TS-1/TS order — this is the regression case.
    await db.insert(hkiTable).values([
      { prodiId, kind: 'penelitian', judul: 'HKI TS', jenisId: jenisHkiId, dosenId, academicYearId: period.ts.id, status: 'verified' },
      { prodiId, kind: 'penelitian', judul: 'HKI TS-2', jenisId: jenisHkiId, dosenId, academicYearId: period.ts2.id, status: 'verified' },
      { prodiId, kind: 'penelitian', judul: 'HKI TS-1', jenisId: jenisHkiId, dosenId, academicYearId: period.ts1.id, status: 'verified' },
    ]);

    const model = await compileHkiTable(db, { prodiId, period, mode: 'export' }, 'penelitian');
    expect(model.rows.map((row) => (row.cells[1] as { v: unknown }).v)).toEqual(['HKI TS-2', 'HKI TS-1', 'HKI TS']);
  });
});
