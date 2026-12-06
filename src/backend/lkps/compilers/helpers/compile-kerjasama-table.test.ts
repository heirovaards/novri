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
import { kerjasamaDanaTable } from '../../../db/tables/kerjasama-dana.table';
import { kerjasamaTable } from '../../../db/tables/kerjasama.table';
import { lkpsPeriodTable } from '../../../db/tables/lkps-period.table';
import { mitraTable } from '../../../db/tables/mitra.table';
import { prodiTable } from '../../../db/tables/prodi.table';
import { resolvePeriodYears } from '../../../features/period/lib/resolve-period-years';
import { compileKerjasamaTable } from './compile-kerjasama-table';

const db = getTestDb();
const USER_ID = 'kerjasama-cmp';
let prodiId: string;
let mitraId: string;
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
  await createTestUserRow({ id: USER_ID, email: `${USER_ID}@test.local`, name: 'Kerjasama Compiler' });

  const [tsYear] = await db.select().from(academicYearTable).where(eq(academicYearTable.startYear, 2025)).limit(1);
  await clearEntryTables();
  const [periodRow] = await db.insert(lkpsPeriodTable).values({ prodiId, tsYearId: tsYear!.id, status: 'open', createdBy: USER_ID }).returning();
  period = await resolvePeriodYears(db, periodRow!);

  const [mitra] = await db.insert(mitraTable).values({ prodiId, nama: 'PT Mitra Riset' }).returning({ id: mitraTable.id });
  mitraId = mitra!.id;
});

beforeEach(async () => {
  await db.delete(evidenceLinkTable);
  await db.delete(fileTable);
  await db.delete(kerjasamaDanaTable);
  await db.delete(kerjasamaTable);
});

afterAll(async () => {
  await db.delete(evidenceLinkTable);
  await db.delete(fileTable);
  await clearEntryTables();
  await db.delete(mitraTable);
});

describe('compileKerjasamaTable', () => {
  it('compiles a funded row with Mitra, Pendanaan and evidence, and sums the footers', async () => {
    const [row] = await db.insert(kerjasamaTable).values({ prodiId, kind: 'penelitian', judul: 'Kerjasama A', mitraId, sumberLingkup: 'I', durasiTahun: 3, status: 'verified' }).returning({ id: kerjasamaTable.id });
    await db.insert(kerjasamaDanaTable).values({ kerjasamaId: row!.id, academicYearId: period.ts1.id, amountRp: 15_000_000 });
    const fileId = await uploadFile('bukti-kerjasama-a.pdf');
    await db.insert(evidenceLinkTable).values({ fileId, entityType: 'kerjasama', entityId: row!.id, slot: 'bukti', createdBy: USER_ID });

    const model = await compileKerjasamaTable(db, { prodiId, period, mode: 'export' }, 'penelitian');

    expect(model.code).toBe('3.C.1');
    expect(model.columnCount).toBe(9);
    expect(model.rows).toEqual([
      {
        variant: 'data',
        entry: { entityType: 'kerjasama', id: row!.id, status: 'verified' },
        cells: [
          { v: 1, kind: 'int', align: 'center' },
          { v: 'Kerjasama A', kind: 'text', align: 'left' },
          { v: 'PT Mitra Riset', kind: 'text', align: 'left' },
          { v: 'I', kind: 'text', align: 'center' },
          { v: 3, kind: 'int', align: 'right' },
          { v: null, kind: 'money_juta', align: 'right' },
          { v: 15_000_000, kind: 'money_juta', align: 'right' },
          { v: null, kind: 'money_juta', align: 'right' },
          { v: 'bukti-kerjasama-a.pdf', kind: 'evidence', align: 'left', evidence: [{ fileId, name: 'bukti-kerjasama-a.pdf' }] },
        ],
      },
    ]);
    expect(model.footer).toEqual([
      {
        label: 'Jumlah Dana',
        labelColSpan: 5,
        cells: [{ v: null, kind: 'money_juta', align: 'right', bold: true }, { v: 15_000_000, kind: 'money_juta', align: 'right', bold: true }, { v: null, kind: 'money_juta', align: 'right', bold: true }, { v: null, kind: 'text', align: 'left' }],
      },
      { label: 'Jumlah Mitra Kerjasama', labelColSpan: 8, cells: [{ v: 1, kind: 'int', align: 'right', bold: true }] },
    ]);
  });

  it('excludes a row with no funding entered', async () => {
    await db.insert(kerjasamaTable).values({ prodiId, kind: 'penelitian', judul: 'Belum Didanai', mitraId, sumberLingkup: 'L', durasiTahun: 1, status: 'verified' });

    expect((await compileKerjasamaTable(db, { prodiId, period, mode: 'export' }, 'penelitian')).rows).toEqual([]);
  });

  it('never mixes kind', async () => {
    const [row] = await db.insert(kerjasamaTable).values({ prodiId, kind: 'pkm', judul: 'Kerjasama PkM', mitraId, sumberLingkup: 'L', durasiTahun: 1, status: 'verified' }).returning({ id: kerjasamaTable.id });
    await db.insert(kerjasamaDanaTable).values({ kerjasamaId: row!.id, academicYearId: period.ts.id, amountRp: 1_000_000 });

    expect((await compileKerjasamaTable(db, { prodiId, period, mode: 'export' }, 'penelitian')).rows).toEqual([]);
  });

  // PRD §8.29's second footer counts rows ("Jumlah Kerjasama"), not distinct Mitra like §8.24's
  // own "Jumlah Mitra Kerjasama" — two rows sharing one Mitra prove the two counts really differ.
  it("counts rows, not distinct Mitra, for kind: 'pkm' (PRD §8.29)", async () => {
    const [rowA] = await db.insert(kerjasamaTable).values({ prodiId, kind: 'pkm', judul: 'Kerjasama PkM A', mitraId, sumberLingkup: 'L', durasiTahun: 1, status: 'verified' }).returning({ id: kerjasamaTable.id });
    const [rowB] = await db.insert(kerjasamaTable).values({ prodiId, kind: 'pkm', judul: 'Kerjasama PkM B', mitraId, sumberLingkup: 'L', durasiTahun: 1, status: 'verified' }).returning({ id: kerjasamaTable.id });
    await db.insert(kerjasamaDanaTable).values([
      { kerjasamaId: rowA!.id, academicYearId: period.ts.id, amountRp: 1_000_000 },
      { kerjasamaId: rowB!.id, academicYearId: period.ts.id, amountRp: 2_000_000 },
    ]);

    const model = await compileKerjasamaTable(db, { prodiId, period, mode: 'export' }, 'pkm');
    expect(model.code).toBe('4.C.1');
    expect(model.footer[1]).toEqual({ label: 'Jumlah Kerjasama', labelColSpan: 8, cells: [{ v: 2, kind: 'int', align: 'right', bold: true }] });
  });
});
