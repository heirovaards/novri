import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import type { ResolvedPeriod } from '@shared/types/period.type';
import { getTestDb } from '../../../../../tests/helpers/get-test-db';
import { clearEntryTables } from '../../../../../tests/helpers/clear-entry-tables';
import { seedAcademicYears } from '../../../db/seed/seed-academic-years';
import { seedOrganisation } from '../../../db/seed/seed-organisation';
import { academicYearTable } from '../../../db/tables/academic-year.table';
import { kepuasanItemTable } from '../../../db/tables/kepuasan-item.table';
import { kepuasanSurveyTable } from '../../../db/tables/kepuasan-survey.table';
import { prodiTable } from '../../../db/tables/prodi.table';
import type { RuleCtx } from '../rule.type';
import { ruleV15KepuasanSums100 } from './v15-kepuasan-sums-100.rule';

const db = getTestDb();
let prodiId: string;
let yearId: string;

function ctxFor(row: Record<string, unknown>): RuleCtx {
  return { tx: db as unknown as RuleCtx['tx'], prodiId, period: undefined as unknown as ResolvedPeriod, entityType: 'kepuasan_survey', row, evidence: {}, settings: { ewmpSksRange: { min: 12, max: 16 } } };
}

type ItemInput = { kemampuan: string; pctSangatBaik: number | null; pctBaik: number | null; pctCukup: number | null; pctKurang: number | null };

/** `numeric` columns take a string, not a number, at the Drizzle insert boundary. */
function toNumericInput(items: ItemInput[]): (Omit<ItemInput, 'pctSangatBaik' | 'pctBaik' | 'pctCukup' | 'pctKurang'> & { pctSangatBaik: string | null; pctBaik: string | null; pctCukup: string | null; pctKurang: string | null })[] {
  return items.map((item) => ({
    kemampuan: item.kemampuan,
    pctSangatBaik: item.pctSangatBaik === null ? null : String(item.pctSangatBaik),
    pctBaik: item.pctBaik === null ? null : String(item.pctBaik),
    pctCukup: item.pctCukup === null ? null : String(item.pctCukup),
    pctKurang: item.pctKurang === null ? null : String(item.pctKurang),
  }));
}

async function insertSurvey(items: ItemInput[]): Promise<string> {
  const [survey] = await db.insert(kepuasanSurveyTable).values({ prodiId, academicYearId: yearId, jumlahResponden: 10 }).returning({ id: kepuasanSurveyTable.id });
  const surveyId = survey!.id;
  for (const item of toNumericInput(items)) await db.insert(kepuasanItemTable).values({ surveyId, ...item });
  return surveyId;
}

beforeAll(async () => {
  await seedOrganisation(db);
  await seedAcademicYears(db);
  const [prodi] = await db.select({ id: prodiTable.id }).from(prodiTable).limit(1);
  prodiId = prodi!.id;
  const [year] = await db.select({ id: academicYearTable.id }).from(academicYearTable).limit(1);
  yearId = year!.id;
});

afterEach(async () => {
  await db.delete(kepuasanItemTable);
  await db.delete(kepuasanSurveyTable);
});

afterAll(async () => {
  await clearEntryTables();
});

describe('ruleV15KepuasanSums100', () => {
  it('passes when every row sums to exactly 100', async () => {
    const surveyId = await insertSurvey([{ kemampuan: 'Kerjasama Tim', pctSangatBaik: 25, pctBaik: 25, pctCukup: 25, pctKurang: 25 }]);
    expect(await ruleV15KepuasanSums100.check(ctxFor({ id: surveyId }))).toBeNull();
  });

  it('passes a row at 99.5 (within tolerance)', async () => {
    const surveyId = await insertSurvey([{ kemampuan: 'Kerjasama Tim', pctSangatBaik: 25, pctBaik: 25, pctCukup: 25, pctKurang: 24.5 }]);
    expect(await ruleV15KepuasanSums100.check(ctxFor({ id: surveyId }))).toBeNull();
  });

  it('passes a row at 100.5 (within tolerance)', async () => {
    const surveyId = await insertSurvey([{ kemampuan: 'Kerjasama Tim', pctSangatBaik: 25, pctBaik: 25, pctCukup: 25, pctKurang: 25.5 }]);
    expect(await ruleV15KepuasanSums100.check(ctxFor({ id: surveyId }))).toBeNull();
  });

  it('fails a row at 99.4 (just outside tolerance)', async () => {
    const surveyId = await insertSurvey([{ kemampuan: 'Kerjasama Tim', pctSangatBaik: 25, pctBaik: 25, pctCukup: 25, pctKurang: 24.4 }]);
    const violations = await ruleV15KepuasanSums100.check(ctxFor({ id: surveyId }));
    expect(violations).toEqual([{ ruleId: 'V-15', severity: 'error', field: 'kepuasanItem:Kerjasama Tim', message: 'Persentase Kerjasama Tim berjumlah 99.4%, seharusnya 100%.' }]);
  });

  it('fails a row at 100.6 (just outside tolerance)', async () => {
    const surveyId = await insertSurvey([{ kemampuan: 'Kerjasama Tim', pctSangatBaik: 25, pctBaik: 25, pctCukup: 25, pctKurang: 25.6 }]);
    const violations = await ruleV15KepuasanSums100.check(ctxFor({ id: surveyId }));
    expect(violations).toMatchObject([{ ruleId: 'V-15', message: 'Persentase Kerjasama Tim berjumlah 100.6%, seharusnya 100%.' }]);
  });

  it('reports every failing row, not only the first', async () => {
    const surveyId = await insertSurvey([
      { kemampuan: 'Kerjasama Tim', pctSangatBaik: 10, pctBaik: 10, pctCukup: 10, pctKurang: 10 },
      { kemampuan: 'Etos Kerja', pctSangatBaik: 90, pctBaik: 90, pctCukup: 90, pctKurang: 90 },
      { kemampuan: 'Kepemimpinan', pctSangatBaik: 25, pctBaik: 25, pctCukup: 25, pctKurang: 25 },
    ]);
    const violations = await ruleV15KepuasanSums100.check(ctxFor({ id: surveyId }));
    expect(violations).toHaveLength(2);
  });

  it('skips a row with a missing percentage rather than comparing against nothing', async () => {
    const surveyId = await insertSurvey([{ kemampuan: 'Kerjasama Tim', pctSangatBaik: null, pctBaik: 25, pctCukup: 25, pctKurang: 25 }]);
    expect(await ruleV15KepuasanSums100.check(ctxFor({ id: surveyId }))).toBeNull();
  });
});
