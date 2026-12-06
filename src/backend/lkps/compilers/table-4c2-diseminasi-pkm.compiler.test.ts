import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { ResolvedPeriod } from '@shared/types/period.type';
import { getTestDb } from '../../../../tests/helpers/get-test-db';
import { clearEntryTables } from '../../../../tests/helpers/clear-entry-tables';
import { createTestUserRow } from '../../../../tests/helpers/create-test-user-row';
import { seedAcademicYears } from '../../db/seed/seed-academic-years';
import { seedOrganisation } from '../../db/seed/seed-organisation';
import { academicYearTable } from '../../db/tables/academic-year.table';
import { diseminasiTable } from '../../db/tables/diseminasi.table';
import { dosenTable } from '../../db/tables/dosen.table';
import { evidenceLinkTable } from '../../db/tables/evidence-link.table';
import { fileTable } from '../../db/tables/file.table';
import { lkpsPeriodTable } from '../../db/tables/lkps-period.table';
import { prodiTable } from '../../db/tables/prodi.table';
import { tridharmaDosenTable } from '../../db/tables/tridharma-dosen.table';
import { tridharmaTable } from '../../db/tables/tridharma.table';
import { resolvePeriodYears } from '../../features/period/lib/resolve-period-years';
import { compileTable4c2DiseminasiPkm } from './table-4c2-diseminasi-pkm.compiler';

const db = getTestDb();
const USER_ID = 'diseminasi-cmp';
let prodiId: string;
let dosenId: string;
let pkmId: string;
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
  await createTestUserRow({ id: USER_ID, email: `${USER_ID}@test.local`, name: 'Diseminasi Compiler' });

  const [tsYear] = await db.select().from(academicYearTable).where(eq(academicYearTable.startYear, 2025)).limit(1);
  await clearEntryTables();
  const [periodRow] = await db.insert(lkpsPeriodTable).values({ prodiId, tsYearId: tsYear!.id, status: 'open', createdBy: USER_ID }).returning();
  period = await resolvePeriodYears(db, periodRow!);

  const [dosen] = await db.insert(dosenTable).values({ prodiId, nidn: '0401019130', nama: 'Dr. Diseminasi' }).returning({ id: dosenTable.id });
  dosenId = dosen!.id;
});

beforeEach(async () => {
  await db.delete(evidenceLinkTable);
  await db.delete(fileTable);
  await db.delete(diseminasiTable);
  await db.delete(tridharmaDosenTable);
  await db.delete(tridharmaTable);

  const [pkm] = await db.insert(tridharmaTable).values({ prodiId, kind: 'pkm', judul: 'PkM Desa Binaan', ownerDosenId: dosenId, status: 'verified' }).returning({ id: tridharmaTable.id });
  pkmId = pkm!.id;
  await db.insert(tridharmaDosenTable).values({ tridharmaId: pkmId, dosenId, peran: 'ketua' });
});

afterAll(async () => {
  await db.delete(evidenceLinkTable);
  await db.delete(fileTable);
  await db.delete(diseminasiTable);
  await db.delete(tridharmaDosenTable);
  await db.delete(tridharmaTable);
  await clearEntryTables();
  await db.delete(dosenTable);
});

async function insertRow(values: Partial<typeof diseminasiTable.$inferInsert> = {}): Promise<string> {
  const merged = { prodiId, tridharmaId: pkmId, ownerDosenId: dosenId, academicYearId: period.ts1.id, status: 'verified' as const, ...values };
  const [row] = await db.insert(diseminasiTable).values(merged).returning({ id: diseminasiTable.id });
  return row!.id;
}

describe('compileTable4c2DiseminasiPkm', () => {
  it('compiles a row with a check mark against its own Tahun Akademik column', async () => {
    const id = await insertRow({ lingkup: 'N', academicYearId: period.ts1.id });
    const fileId = await uploadFile('bukti-diseminasi.pdf');
    await db.insert(evidenceLinkTable).values({ fileId, entityType: 'diseminasi', entityId: id, slot: 'bukti', createdBy: USER_ID });

    const model = await compileTable4c2DiseminasiPkm(db, { prodiId, period, mode: 'export' });

    expect(model.code).toBe('4.C.2');
    expect(model.columnCount).toBe(8);
    expect(model.rows).toEqual([
      {
        variant: 'data',
        entry: { entityType: 'diseminasi', id, status: 'verified' },
        cells: [
          { v: 1, kind: 'int', align: 'center' },
          { v: 'Dr. Diseminasi', kind: 'text', align: 'left' },
          { v: 'PkM Desa Binaan', kind: 'text', align: 'left' },
          { v: 'N', kind: 'text', align: 'center' },
          { v: null, kind: 'check', align: 'center' },
          { v: '√', kind: 'check', align: 'center' },
          { v: null, kind: 'check', align: 'center' },
          { v: 'bukti-diseminasi.pdf', kind: 'evidence', align: 'left', evidence: [{ fileId, name: 'bukti-diseminasi.pdf' }] },
        ],
      },
    ]);
  });

  it('counts two disseminations of one PkM as one Judul PkM but two Diseminasi rows, split by lingkup', async () => {
    await insertRow({ lingkup: 'N', academicYearId: period.ts2.id });
    await insertRow({ lingkup: 'L', academicYearId: period.ts.id });

    const model = await compileTable4c2DiseminasiPkm(db, { prodiId, period, mode: 'export' });

    expect(model.rows).toHaveLength(2);
    expect(model.footer).toEqual([
      { label: 'Jumlah Judul PkM', labelColSpan: 7, cells: [{ v: 1, kind: 'int', align: 'right', bold: true }] },
      { label: 'Jumlah Diseminasi Hasil PkM', labelColSpan: 7, cells: [{ v: 2, kind: 'int', align: 'right', bold: true }] },
      { label: 'Jumlah PkM Lokal', labelColSpan: 7, cells: [{ v: 1, kind: 'int', align: 'right', bold: true }] },
      { label: 'Jumlah PkM Nasional', labelColSpan: 7, cells: [{ v: 1, kind: 'int', align: 'right', bold: true }] },
      { label: 'Jumlah PkM Internasional', labelColSpan: 7, cells: [{ v: null, kind: 'int', align: 'right', bold: true }] },
    ]);
  });

  it('never shows a draft or submitted-only row in export mode', async () => {
    await insertRow({ status: 'draft' });
    await insertRow({ status: 'submitted' });

    const exportModel = await compileTable4c2DiseminasiPkm(db, { prodiId, period, mode: 'export' });
    expect(exportModel.rows).toEqual([]);

    const previewModel = await compileTable4c2DiseminasiPkm(db, { prodiId, period, mode: 'preview' });
    expect(previewModel.rows).toHaveLength(1);
  });
});
