import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { ResolvedPeriod } from '@shared/types/period.type';
import { getTestDb } from '../../../../tests/helpers/get-test-db';
import { clearEntryTables } from '../../../../tests/helpers/clear-entry-tables';
import { createTestUserRow } from '../../../../tests/helpers/create-test-user-row';
import { seedAcademicYears } from '../../db/seed/seed-academic-years';
import { seedOrganisation } from '../../db/seed/seed-organisation';
import { academicYearTable } from '../../db/tables/academic-year.table';
import { dosenTable } from '../../db/tables/dosen.table';
import { evidenceLinkTable } from '../../db/tables/evidence-link.table';
import { fileTable } from '../../db/tables/file.table';
import { lkpsPeriodTable } from '../../db/tables/lkps-period.table';
import { prodiTable } from '../../db/tables/prodi.table';
import { publikasiTable } from '../../db/tables/publikasi.table';
import { resolvePeriodYears } from '../../features/period/lib/resolve-period-years';
import { compileTable3c2Publikasi } from './table-3c2-publikasi.compiler';

const db = getTestDb();
const USER_ID = 'publikasi-cmp';
let prodiId: string;
let dosenId: string;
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
  const [prodi] = await db.select({ id: prodiTable.id }).from(prodiTable).limit(1);
  prodiId = prodi!.id;
  await createTestUserRow({ id: USER_ID, email: `${USER_ID}@test.local`, name: 'Publikasi Compiler' });

  const [tsYear] = await db.select().from(academicYearTable).where(eq(academicYearTable.startYear, 2025)).limit(1);
  await clearEntryTables();
  const [periodRow] = await db.insert(lkpsPeriodTable).values({ prodiId, tsYearId: tsYear!.id, status: 'open', createdBy: USER_ID }).returning();
  period = await resolvePeriodYears(db, periodRow!);

  const [dosen] = await db.insert(dosenTable).values({ prodiId, nidn: '0401019120', nama: 'Dr. Publikasi' }).returning({ id: dosenTable.id });
  dosenId = dosen!.id;
});

beforeEach(async () => {
  await db.delete(evidenceLinkTable);
  await db.delete(fileTable);
  await db.delete(publikasiTable);
});

afterAll(async () => {
  await db.delete(evidenceLinkTable);
  await db.delete(fileTable);
  await clearEntryTables();
  await db.delete(dosenTable);
});

describe('compileTable3c2Publikasi', () => {
  it('compiles a row with a check mark against its own Tahun Terbit column, and counts the footer per year', async () => {
    const [row] = await db
      .insert(publikasiTable)
      .values({ prodiId, dosenId, judul: 'Publikasi A', jenis: 'S2', academicYearId: period.ts1.id, status: 'verified' })
      .returning({ id: publikasiTable.id });
    const fileId = await uploadFile('bukti-publikasi-a.pdf');
    await db.insert(evidenceLinkTable).values({ fileId, entityType: 'publikasi', entityId: row!.id, slot: 'bukti', createdBy: USER_ID });

    const model = await compileTable3c2Publikasi(db, { prodiId, period, mode: 'export' });

    expect(model.code).toBe('3.C.2');
    expect(model.columnCount).toBe(8);
    expect(model.rows).toEqual([
      {
        variant: 'data',
        entry: { entityType: 'publikasi', id: row!.id, status: 'verified' },
        cells: [
          { v: 1, kind: 'int', align: 'center' },
          { v: 'Dr. Publikasi', kind: 'text', align: 'left' },
          { v: 'Publikasi A', kind: 'text', align: 'left' },
          { v: 'S2', kind: 'text', align: 'center' },
          { v: null, kind: 'check', align: 'center' },
          { v: '√', kind: 'check', align: 'center' },
          { v: null, kind: 'check', align: 'center' },
          { v: 'bukti-publikasi-a.pdf', kind: 'evidence', align: 'left', evidence: [{ fileId, name: 'bukti-publikasi-a.pdf' }] },
        ],
      },
    ]);
    expect(model.footer).toEqual([
      { label: 'Jumlah Publikasi', labelColSpan: 4, cells: [{ v: 0, kind: 'int', align: 'center', bold: true }, { v: 1, kind: 'int', align: 'center', bold: true }, { v: 0, kind: 'int', align: 'center', bold: true }, { v: null, kind: 'text', align: 'left' }] },
    ]);
  });

  it('never shows a draft row', async () => {
    await db.insert(publikasiTable).values({ prodiId, dosenId, judul: 'Publikasi Draf', jenis: 'T', academicYearId: period.ts.id, status: 'draft' });

    expect((await compileTable3c2Publikasi(db, { prodiId, period, mode: 'export' })).rows).toEqual([]);
  });
});
