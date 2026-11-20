import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { ResolvedPeriod } from '@shared/types/period.type';
import { getTestDb } from '../../../../tests/helpers/get-test-db';
import { clearEntryTables } from '../../../../tests/helpers/clear-entry-tables';
import { createTestUserRow } from '../../../../tests/helpers/create-test-user-row';
import { seedOrganisation } from '../../db/seed/seed-organisation';
import { seedAcademicYears } from '../../db/seed/seed-academic-years';
import { academicYearTable } from '../../db/tables/academic-year.table';
import { lkpsPeriodTable } from '../../db/tables/lkps-period.table';
import { lulusanTable } from '../../db/tables/lulusan.table';
import { periodTableFlagTable } from '../../db/tables/period-table-flag.table';
import { pimpinanUnitTable } from '../../db/tables/pimpinan-unit.table';
import { prodiTable } from '../../db/tables/prodi.table';
import { resolvePeriodYears } from '../../features/period/lib/resolve-period-years';
import { computeTableStatus } from './compute-table-status';

const db = getTestDb();
let prodiId: string;
let period: ResolvedPeriod;

/** A complete `pimpinan_unit` row: every `requiredOnSubmit` field filled, so V-01 passes. */
function completeRow(status: 'draft' | 'submitted' | 'verified' | 'returned') {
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

function completeLulusan(academicYearId: string) {
  return {
    prodiId,
    academicYearId,
    status: 'verified' as const,
    jumlahLulusan: 40,
    jumlahTerlacak: 30,
    rataTungguBulan: '3.50',
    infokom: 20,
    nonInfokom: 10,
    multinasional: 5,
    nasional: 20,
    wirausaha: 5,
  };
}

beforeAll(async () => {
  await seedOrganisation(db);
  await seedAcademicYears(db);
  const [prodi] = await db.select({ id: prodiTable.id }).from(prodiTable).limit(1);
  prodiId = prodi!.id;
  await createTestUserRow({ id: 'status-user', email: 'status-user@test.local', name: 'Status User' });

  // Not the earliest year: `resolvePeriodYears` needs TS-1, TS-2 and TS-3 behind the anchor.
  const [tsYear] = await db.select().from(academicYearTable).where(eq(academicYearTable.startYear, 2025)).limit(1);
  // Rows another test file left behind still reference its period; clear them before the delete.
  await db.delete(periodTableFlagTable);
  await db.delete(pimpinanUnitTable);
  await db.delete(lulusanTable);
  await clearEntryTables();
  const [row] = await db.insert(lkpsPeriodTable).values({ prodiId, tsYearId: tsYear!.id, status: 'open', createdBy: 'status-user' }).returning();
  period = await resolvePeriodYears(db, row!);
});

beforeEach(async () => {
  await db.delete(periodTableFlagTable);
  await db.delete(pimpinanUnitTable);
  await db.delete(lulusanTable);
});

// `period_table_flag` rows outlive this file and would block the next one's `lkps_period`
// cleanup, so this file clears what it created.
afterAll(async () => {
  await db.delete(periodTableFlagTable);
  await db.delete(pimpinanUnitTable);
  await db.delete(lulusanTable);
  await clearEntryTables();
});

describe('computeTableStatus', () => {
  it('is not_started for an empty table that is not marked Nihil', async () => {
    const result = await computeTableStatus(db, { tableCode: '1.A.1', prodiId, period });

    expect(result).toEqual({ tableCode: '1.A.1', status: 'not_started', isNihil: false, nihilNote: null });
  });

  it('is complete for an empty table marked Nihil, and carries the note', async () => {
    await db.insert(periodTableFlagTable).values({ periodId: period.id, tableCode: '1.A.1', isNihil: true, note: 'Tidak ada data.' });

    const result = await computeTableStatus(db, { tableCode: '1.A.1', prodiId, period });

    expect(result).toEqual({ tableCode: '1.A.1', status: 'complete', isNihil: true, nihilNote: 'Tidak ada data.' });
  });

  it('is incomplete while an entry is still draft or returned', async () => {
    await db.insert(pimpinanUnitTable).values(completeRow('draft'));
    expect((await computeTableStatus(db, { tableCode: '1.A.1', prodiId, period })).status).toBe('incomplete');

    await db.delete(pimpinanUnitTable);
    await db.insert(pimpinanUnitTable).values(completeRow('returned'));
    expect((await computeTableStatus(db, { tableCode: '1.A.1', prodiId, period })).status).toBe('incomplete');
  });

  it('is incomplete when a submitted entry has a validation error', async () => {
    await db.insert(pimpinanUnitTable).values({ ...completeRow('submitted'), tupoksi: null });

    expect((await computeTableStatus(db, { tableCode: '1.A.1', prodiId, period })).status).toBe('incomplete');
  });

  it('is awaiting_verification when every entry is submitted or verified and at least one waits', async () => {
    await db.insert(pimpinanUnitTable).values([completeRow('submitted'), completeRow('verified')]);

    expect((await computeTableStatus(db, { tableCode: '1.A.1', prodiId, period })).status).toBe('awaiting_verification');
  });

  it('is complete when every entry is verified and clean', async () => {
    await db.insert(pimpinanUnitTable).values(completeRow('verified'));

    expect((await computeTableStatus(db, { tableCode: '1.A.1', prodiId, period })).status).toBe('complete');
  });

  it('ignores a stale Nihil flag once the table has entries', async () => {
    await db.insert(periodTableFlagTable).values({ periodId: period.id, tableCode: '1.A.1', isNihil: true });
    await db.insert(pimpinanUnitTable).values(completeRow('verified'));

    const result = await computeTableStatus(db, { tableCode: '1.A.1', prodiId, period });

    expect(result.status).toBe('complete');
    expect(result.isNihil).toBe(true);
  });

  it('holds a year table incomplete until every required year has a record', async () => {
    await db.insert(lulusanTable).values([completeLulusan(period.ts2.id), completeLulusan(period.ts1.id)]);
    expect((await computeTableStatus(db, { tableCode: '2.B.4', prodiId, period })).status).toBe('incomplete');

    await db.insert(lulusanTable).values(completeLulusan(period.ts.id));
    expect((await computeTableStatus(db, { tableCode: '2.B.4', prodiId, period })).status).toBe('complete');
  });

  it('counts only rows the table owns, for an entity that feeds two of them', async () => {
    // 1.A.2 and 1.A.3 are both `dana`, split by `rowFilter`; an empty 1.A.3 stays not_started
    // however many 1.A.2 rows exist.
    expect((await computeTableStatus(db, { tableCode: '1.A.3', prodiId, period })).status).toBe('not_started');
  });
});
