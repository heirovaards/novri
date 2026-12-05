import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { ResolvedPeriod } from '@shared/types/period.type';
import type { RuleViolation } from '@shared/types/action-result.type';
import { getTestDb } from '../../../../../tests/helpers/get-test-db';
import { clearEntryTables } from '../../../../../tests/helpers/clear-entry-tables';
import { createTestUserRow } from '../../../../../tests/helpers/create-test-user-row';
import { seedOrganisation } from '../../../db/seed/seed-organisation';
import { seedAcademicYears } from '../../../db/seed/seed-academic-years';
import { academicYearTable } from '../../../db/tables/academic-year.table';
import { lkpsPeriodTable } from '../../../db/tables/lkps-period.table';
import { prodiTable } from '../../../db/tables/prodi.table';
import { uppsProgramTable } from '../../../db/tables/upps-program.table';
import type { RuleCtx } from '../rule.type';
import { ruleV24UppsProgramDates } from './v24-upps-program-dates.rule';

const db = getTestDb();
let prodiId: string;
let tsYearId: string;
let periodId: string;

function ctxFor(row: Record<string, unknown>): RuleCtx {
  return {
    tx: db as unknown as RuleCtx['tx'],
    prodiId,
    period: undefined as unknown as ResolvedPeriod,
    entityType: 'upps_program',
    row,
    evidence: {},
    settings: { ewmpSksRange: { min: 12, max: 16 } },
  };
}

const asList = (found: RuleViolation | RuleViolation[] | null): RuleViolation[] => (found === null ? [] : Array.isArray(found) ? found : [found]);

async function insertProgram(values: Partial<typeof uppsProgramTable.$inferInsert>): Promise<string> {
  const [row] = await db
    .insert(uppsProgramTable)
    .values({ prodiId, periodId, jenisProgram: 'Sarjana', namaPs: 'Sistem Informasi', status: 'draft', ...values })
    .returning({ id: uppsProgramTable.id });
  return row!.id;
}

beforeAll(async () => {
  await seedOrganisation(db);
  await seedAcademicYears(db);
  const [prodi] = await db.select({ id: prodiTable.id }).from(prodiTable).limit(1);
  prodiId = prodi!.id;
  const years = await db.select({ id: academicYearTable.id }).from(academicYearTable).orderBy(academicYearTable.label).limit(5);
  tsYearId = years[4]!.id;
  await createTestUserRow({ id: 'kaprodi-v24', email: 'kaprodi-v24@test.local', name: 'Kaprodi V24' });
});

beforeEach(async () => {
  await db.delete(uppsProgramTable);
  await clearEntryTables();
  // The previous test's own period row, not otherwise cleared — this file had no `afterAll` at
  // all until found by Phase 12's exclusive gate, leaking one `lkps_period` row per test forever.
  await db.delete(lkpsPeriodTable);
  const [period] = await db.insert(lkpsPeriodTable).values({ prodiId, tsYearId, status: 'open', createdBy: 'kaprodi-v24' }).returning({ id: lkpsPeriodTable.id });
  periodId = period!.id;
});

afterAll(async () => {
  await db.delete(uppsProgramTable);
  await clearEntryTables();
  await db.delete(lkpsPeriodTable);
});

describe('ruleV24UppsProgramDates — the dates', () => {
  it('passes when the accreditation expires after it was granted', async () => {
    const found = await ruleV24UppsProgramDates.check(ctxFor({ id: randomUUID(), periodId, skTanggal: '2023-01-10', tanggalKadaluarsa: '2028-01-10' }));
    expect(found).toBeNull();
  });

  it('fails when the expiry is before the SK date', async () => {
    const found = await ruleV24UppsProgramDates.check(ctxFor({ id: randomUUID(), periodId, skTanggal: '2028-01-10', tanggalKadaluarsa: '2023-01-10' }));
    expect(asList(found)).toEqual([{ ruleId: 'V-24', severity: 'error', field: 'tanggalKadaluarsa', message: 'Tanggal kedaluwarsa harus setelah tanggal SK.' }]);
  });

  it('fails when the two dates are equal, since the instrument wants expiry strictly after', async () => {
    const found = await ruleV24UppsProgramDates.check(ctxFor({ id: randomUUID(), periodId, skTanggal: '2023-01-10', tanggalKadaluarsa: '2023-01-10' }));
    expect(asList(found)).toHaveLength(1);
  });

  it('leaves a missing date to V-01 rather than reporting it twice', async () => {
    expect(await ruleV24UppsProgramDates.check(ctxFor({ id: randomUUID(), periodId, skTanggal: null, tanggalKadaluarsa: '2028-01-10' }))).toBeNull();
  });
});

describe('ruleV24UppsProgramDates — "Program studi ini"', () => {
  it('passes when this is the only row flagged in the period', async () => {
    const id = await insertProgram({ isSelf: true, skTanggal: '2023-01-10', tanggalKadaluarsa: '2028-01-10' });

    const found = await ruleV24UppsProgramDates.check(ctxFor({ id, periodId, isSelf: true, skTanggal: '2023-01-10', tanggalKadaluarsa: '2028-01-10' }));

    expect(found).toBeNull();
  });

  // A second live flagged row cannot be inserted at all: `upps_program_period_self_key` is a
  // partial unique index on (period_id) where is_self and deleted_at is null. The rule exists to
  // say so in Indonesian before the database says it in Postgres, so the case under test is a row
  // being saved while another already holds the flag.
  it('fails when another row of the same period already holds the flag', async () => {
    await insertProgram({ isSelf: true, namaPs: 'Teknik Informatika' });

    const found = await ruleV24UppsProgramDates.check(ctxFor({ id: randomUUID(), periodId, isSelf: true }));

    expect(asList(found)).toEqual([{ ruleId: 'V-24', severity: 'error', field: 'isSelf', message: 'Hanya satu program studi yang dapat ditandai sebagai program studi ini.' }]);
  });

  it('ignores a soft-deleted flagged row', async () => {
    await insertProgram({ isSelf: true, namaPs: 'Teknik Informatika', deletedAt: new Date() });
    const id = await insertProgram({ isSelf: true });

    expect(await ruleV24UppsProgramDates.check(ctxFor({ id, periodId, isSelf: true }))).toBeNull();
  });

  it('does not accuse a row of colliding with itself', async () => {
    const id = await insertProgram({ isSelf: true });

    expect(await ruleV24UppsProgramDates.check(ctxFor({ id, periodId, isSelf: true }))).toBeNull();
  });

  it('reports both problems at once when a row has each', async () => {
    await insertProgram({ isSelf: true, namaPs: 'Teknik Informatika' });

    const found = await ruleV24UppsProgramDates.check(ctxFor({ id: randomUUID(), periodId, isSelf: true, skTanggal: '2028-01-10', tanggalKadaluarsa: '2023-01-10' }));

    expect(asList(found).map((violation) => violation.field)).toEqual(['tanggalKadaluarsa', 'isSelf']);
  });
});
