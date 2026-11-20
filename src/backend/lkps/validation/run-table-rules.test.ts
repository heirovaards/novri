import { randomUUID } from 'node:crypto';
import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { ResolvedPeriod } from '@shared/types/period.type';
import { getTestDb } from '../../../../tests/helpers/get-test-db';
import { clearEntryTables } from '../../../../tests/helpers/clear-entry-tables';
import { createTestUserRow } from '../../../../tests/helpers/create-test-user-row';
import { seedOrganisation } from '../../db/seed/seed-organisation';
import { seedAcademicYears } from '../../db/seed/seed-academic-years';
import { academicYearTable } from '../../db/tables/academic-year.table';
import { danaTable } from '../../db/tables/dana.table';
import { evidenceLinkTable } from '../../db/tables/evidence-link.table';
import { fileTable } from '../../db/tables/file.table';
import { lkpsPeriodTable } from '../../db/tables/lkps-period.table';
import { periodTableFlagTable } from '../../db/tables/period-table-flag.table';
import { pimpinanUnitTable } from '../../db/tables/pimpinan-unit.table';
import { prodiTable } from '../../db/tables/prodi.table';
import { resolvePeriodYears } from '../../features/period/lib/resolve-period-years';
import { runTableRules } from './run-table-rules';

const db = getTestDb();
let prodiId: string;
let period: ResolvedPeriod;

function completeRow(status: 'draft' | 'submitted' | 'verified' = 'draft') {
  return {
    prodiId,
    periodId: period.id,
    status,
    unitKerja: 'Program Studi Sistem Informasi',
    namaKetua: '[Nama Dosen 1]',
    periodeJabatan: '2024-2028',
    pendidikanTerakhir: 'S3',
    jabatanFungsional: 'Lektor',
    tupoksi: 'Memimpin penyelenggaraan program studi.',
  };
}

beforeAll(async () => {
  await seedOrganisation(db);
  await seedAcademicYears(db);
  const [prodi] = await db.select({ id: prodiTable.id }).from(prodiTable).limit(1);
  prodiId = prodi!.id;
  await createTestUserRow({ id: 'table-rules-user', email: 'table-rules-user@test.local', name: 'Table Rules User' });

  const [tsYear] = await db.select().from(academicYearTable).where(eq(academicYearTable.startYear, 2025)).limit(1);
  // Rows another test file left behind still reference its period; clear them before the delete.
  await db.delete(evidenceLinkTable);
  await db.delete(fileTable);
  await db.delete(pimpinanUnitTable);
  await db.delete(danaTable);
  await db.delete(periodTableFlagTable);
  await clearEntryTables();
  const [row] = await db.insert(lkpsPeriodTable).values({ prodiId, tsYearId: tsYear!.id, status: 'open', createdBy: 'table-rules-user' }).returning();
  period = await resolvePeriodYears(db, row!);
});

beforeEach(async () => {
  await db.delete(evidenceLinkTable);
  await db.delete(fileTable);
  await db.delete(pimpinanUnitTable);
  await db.delete(danaTable);
});

// Clearing only in beforeEach leaves the last test's rows behind, and every later file that
// deletes lkps_period then dies on a live FK — in files this one never touched.
afterAll(async () => {
  await db.delete(evidenceLinkTable);
  await db.delete(fileTable);
  await db.delete(pimpinanUnitTable);
  await db.delete(danaTable);
});

describe('runTableRules', () => {
  it('returns nothing for a table with no entries', async () => {
    expect(await runTableRules(db, { tableCode: '1.A.1', prodiId, period })).toEqual([]);
  });

  it('returns one result per entry, with the row for the caller to summarise', async () => {
    await db.insert(pimpinanUnitTable).values([completeRow(), completeRow()]);

    const results = await runTableRules(db, { tableCode: '1.A.1', prodiId, period });

    expect(results).toHaveLength(2);
    expect(results[0]).toMatchObject({ entityType: 'pimpinan_unit', violations: [] });
    expect(results[0]?.row.unitKerja).toBe('Program Studi Sistem Informasi');
  });

  it('reports the entry that breaks a rule and leaves the clean one alone', async () => {
    await db.insert(pimpinanUnitTable).values([completeRow(), { ...completeRow(), tupoksi: null, namaKetua: null }]);

    const results = await runTableRules(db, { tableCode: '1.A.1', prodiId, period });

    const broken = results.find((result) => result.violations.length > 0);
    expect(broken?.violations.map((violation) => violation.field).sort()).toEqual(['namaKetua', 'tupoksi']);
    expect(results.filter((result) => result.violations.length === 0)).toHaveLength(1);
  });

  it('takes the evidence it loads into account, so a linked file clears V-02', async () => {
    const [entry] = await db.insert(danaTable).values({ prodiId, kind: 'sumber', labelCustom: 'Hibah Yayasan', status: 'draft' }).returning({ id: danaTable.id });

    const before = await runTableRules(db, { tableCode: '1.A.2', prodiId, period });
    expect(before[0]?.violations.some((violation) => violation.ruleId === 'V-02')).toBe(true);

    const [file] = await db
      .insert(fileTable)
      .values({ prodiId, storageKey: `${prodiId}/b.pdf`, originalName: 'b.pdf', mime: 'application/pdf', sizeBytes: 9, sha256: randomUUID(), uploadedBy: 'table-rules-user' })
      .returning({ id: fileTable.id });
    await db.insert(evidenceLinkTable).values({ fileId: file!.id, entityType: 'dana', entityId: entry!.id, slot: 'bukti' });

    const after = await runTableRules(db, { tableCode: '1.A.2', prodiId, period });
    expect(after[0]?.violations.some((violation) => violation.ruleId === 'V-02')).toBe(false);
  });

  it('checks only the rows the table owns when one entity feeds two tables', async () => {
    await db.insert(danaTable).values([
      { prodiId, kind: 'sumber', labelCustom: 'Hibah Yayasan', status: 'draft' },
      { prodiId, kind: 'penggunaan', labelCustom: 'Belanja Operasional', status: 'draft' },
      { prodiId, kind: 'penggunaan', labelCustom: 'Belanja Modal', status: 'draft' },
    ]);

    expect(await runTableRules(db, { tableCode: '1.A.2', prodiId, period })).toHaveLength(1);
    expect(await runTableRules(db, { tableCode: '1.A.3', prodiId, period })).toHaveLength(2);
  });

  it('checks the entries it is handed instead of loading them again', async () => {
    await db.insert(pimpinanUnitTable).values(completeRow());
    const rows = await db.select().from(pimpinanUnitTable);

    const results = await runTableRules(db, { tableCode: '1.A.1', prodiId, period, entries: rows as unknown as Record<string, unknown>[] });

    expect(results).toHaveLength(1);
  });
});
