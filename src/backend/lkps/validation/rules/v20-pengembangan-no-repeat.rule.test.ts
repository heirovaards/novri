import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { ResolvedPeriod } from '@shared/types/period.type';
import { getTestDb } from '../../../../../tests/helpers/get-test-db';
import { clearEntryTables } from '../../../../../tests/helpers/clear-entry-tables';
import { academicYearTable } from '../../../db/tables/academic-year.table';
import { dosenTable } from '../../../db/tables/dosen.table';
import { pengembanganDtprTable } from '../../../db/tables/pengembangan-dtpr.table';
import { prodiTable } from '../../../db/tables/prodi.table';
import { refOptionTable } from '../../../db/tables/ref-option.table';
import { seedAcademicYears } from '../../../db/seed/seed-academic-years';
import { seedOrganisation } from '../../../db/seed/seed-organisation';
import { seedReferenceLists } from '../../../db/seed/seed-reference-lists';
import type { RuleCtx } from '../rule.type';
import { ruleV20PengembanganNoRepeat } from './v20-pengembangan-no-repeat.rule';

const db = getTestDb();
let prodiId: string;
let dosenId: string;
let jenisId: string;
let ts2Id: string;
let ts1Id: string;

function ctxFor(row: Record<string, unknown>, period: Partial<ResolvedPeriod>): RuleCtx {
  return { tx: db as unknown as RuleCtx['tx'], prodiId, period: period as ResolvedPeriod, entityType: 'pengembangan_dtpr', row, evidence: {}, settings: {} as RuleCtx['settings'] };
}

beforeAll(async () => {
  await seedOrganisation(db);
  await seedAcademicYears(db);
  await seedReferenceLists(db);
  const [prodi] = await db.select({ id: prodiTable.id }).from(prodiTable).limit(1);
  prodiId = prodi!.id;
  const years = await db.select({ id: academicYearTable.id, label: academicYearTable.label, startYear: academicYearTable.startYear }).from(academicYearTable).where(eq(academicYearTable.startYear, 2024));
  const [y2024] = years;
  ts1Id = y2024!.id;
  const [y2023] = await db.select({ id: academicYearTable.id }).from(academicYearTable).where(eq(academicYearTable.startYear, 2023)).limit(1);
  ts2Id = y2023!.id;

  const [jenis] = await db.select({ id: refOptionTable.id }).from(refOptionTable).where(eq(refOptionTable.type, 'jenis_pengembangan_dtpr')).limit(1);
  jenisId = jenis!.id;

  await clearEntryTables();
  const [dosen] = await db.insert(dosenTable).values({ prodiId, nidn: '0401019044', nama: 'Dr. V20' }).returning({ id: dosenTable.id });
  dosenId = dosen!.id;
});

beforeEach(async () => {
  await db.delete(pengembanganDtprTable);
});

afterAll(async () => {
  await clearEntryTables();
  await db.delete(dosenTable);
});

/** Only the three ids `ruleV20PengembanganNoRepeat` reads. */
function periodFor(ts2: string, ts1: string, ts: string): Partial<ResolvedPeriod> {
  return { ts2: { id: ts2, label: 'TS-2', startYear: 2023 }, ts1: { id: ts1, label: 'TS-1', startYear: 2024 }, ts: { id: ts, label: 'TS', startYear: 2025 }, ts3: { id: 'ts3', label: 'TS-3', startYear: 2022 } };
}

describe('ruleV20PengembanganNoRepeat', () => {
  it('warns when the same DTPR already has the same Jenis Pengembangan in another year', async () => {
    await db.insert(pengembanganDtprTable).values({ prodiId, dosenId, jenisId, academicYearId: ts2Id, status: 'verified' });
    const [current] = await db.insert(pengembanganDtprTable).values({ prodiId, dosenId, jenisId, academicYearId: ts1Id, status: 'draft' }).returning({ id: pengembanganDtprTable.id });

    expect(await ruleV20PengembanganNoRepeat.check(ctxFor({ id: current!.id, dosenId, jenisId, academicYearId: ts1Id }, periodFor(ts2Id, ts1Id, 'ts')))).toMatchObject({
      ruleId: 'V-20',
      severity: 'warning',
      field: 'jenisId',
    });
  });

  it('passes when the only row is this one itself', async () => {
    const [current] = await db.insert(pengembanganDtprTable).values({ prodiId, dosenId, jenisId, academicYearId: ts1Id, status: 'draft' }).returning({ id: pengembanganDtprTable.id });

    expect(await ruleV20PengembanganNoRepeat.check(ctxFor({ id: current!.id, dosenId, jenisId, academicYearId: ts1Id }, periodFor(ts2Id, ts1Id, 'ts')))).toBeNull();
  });

  it('is silent with no Dosen or Jenis yet', async () => {
    expect(await ruleV20PengembanganNoRepeat.check(ctxFor({ dosenId: null, jenisId: null, academicYearId: ts1Id }, periodFor(ts2Id, ts1Id, 'ts')))).toBeNull();
  });
});
