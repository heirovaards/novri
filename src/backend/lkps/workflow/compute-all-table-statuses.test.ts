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
import { lkpsPeriodTable } from '../../db/tables/lkps-period.table';
import { periodTableFlagTable } from '../../db/tables/period-table-flag.table';
import { pimpinanUnitTable } from '../../db/tables/pimpinan-unit.table';
import { prodiTable } from '../../db/tables/prodi.table';
import { lkpsTableRegistry } from '../registry/lkps-table-registry';
import { resolvePeriodYears } from '../../features/period/lib/resolve-period-years';
import { computeAllTableStatuses } from './compute-all-table-statuses';

const db = getTestDb();
let prodiId: string;
let period: ResolvedPeriod;

beforeAll(async () => {
  await seedOrganisation(db);
  await seedAcademicYears(db);
  const [prodi] = await db.select({ id: prodiTable.id }).from(prodiTable).limit(1);
  prodiId = prodi!.id;
  await createTestUserRow({ id: 'all-status-user', email: 'all-status-user@test.local', name: 'All Status User' });

  const [tsYear] = await db.select().from(academicYearTable).where(eq(academicYearTable.startYear, 2025)).limit(1);
  // Rows another test file left behind still reference its period; clear them before the delete.
  await db.delete(periodTableFlagTable);
  await db.delete(pimpinanUnitTable);
  await db.delete(danaTable);
  await clearEntryTables();
  const [row] = await db.insert(lkpsPeriodTable).values({ prodiId, tsYearId: tsYear!.id, status: 'open', createdBy: 'all-status-user' }).returning();
  period = await resolvePeriodYears(db, row!);
});

beforeEach(async () => {
  await db.delete(periodTableFlagTable);
  await db.delete(pimpinanUnitTable);
  await db.delete(danaTable);
});

// `period_table_flag` rows outlive this file and would block the next one's `lkps_period`
// cleanup, so this file clears what it created.
afterAll(async () => {
  await db.delete(periodTableFlagTable);
  await db.delete(pimpinanUnitTable);
  await db.delete(danaTable);
  await clearEntryTables();
});

describe('computeAllTableStatuses', () => {
  it('answers for all 31 official tables', async () => {
    const statuses = await computeAllTableStatuses(db, { prodiId, period });

    expect(Object.keys(statuses)).toHaveLength(lkpsTableRegistry.length);
    for (const definition of lkpsTableRegistry) {
      expect(statuses[definition.code]?.status).toBe('not_started');
    }
  });

  it('gives the same answer as computeTableStatus does one table at a time', async () => {
    await db.insert(pimpinanUnitTable).values({
      prodiId,
      periodId: period.id,
      status: 'verified',
      unitKerja: 'Program Studi Sistem Informasi',
      namaKetua: '[Nama Dosen 1]',
      periodeJabatan: '2024-2028',
      pendidikanTerakhir: 'S3',
      jabatanFungsional: 'Lektor',
      tupoksi: 'Memimpin penyelenggaraan program studi.',
    });
    await db.insert(periodTableFlagTable).values({ periodId: period.id, tableCode: '1.A.3', isNihil: true, note: 'Belum ada penggunaan dana.' });

    const statuses = await computeAllTableStatuses(db, { prodiId, period });

    expect(statuses['1.A.1']?.status).toBe('complete');
    expect(statuses['1.A.3']).toEqual({ tableCode: '1.A.3', status: 'complete', isNihil: true, nihilNote: 'Belum ada penggunaan dana.' });
    expect(statuses['1.A.2']?.status).toBe('not_started');
  });

  it('splits one entity between the tables it feeds', async () => {
    await db.insert(danaTable).values({ prodiId, kind: 'sumber', labelCustom: 'Hibah Yayasan', status: 'draft' });

    const statuses = await computeAllTableStatuses(db, { prodiId, period });

    expect(statuses['1.A.2']?.status).toBe('incomplete');
    expect(statuses['1.A.3']?.status).toBe('not_started');
  });
});
