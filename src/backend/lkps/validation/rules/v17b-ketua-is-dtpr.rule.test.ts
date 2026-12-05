import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { ResolvedPeriod } from '@shared/types/period.type';
import { getTestDb } from '../../../../../tests/helpers/get-test-db';
import { clearEntryTables } from '../../../../../tests/helpers/clear-entry-tables';
import { academicYearTable } from '../../../db/tables/academic-year.table';
import { dosenTable } from '../../../db/tables/dosen.table';
import { dosenYearTable } from '../../../db/tables/dosen-year.table';
import { prodiTable } from '../../../db/tables/prodi.table';
import { seedAcademicYears } from '../../../db/seed/seed-academic-years';
import { seedOrganisation } from '../../../db/seed/seed-organisation';
import { tridharmaDanaTable } from '../../../db/tables/tridharma-dana.table';
import { tridharmaDosenTable } from '../../../db/tables/tridharma-dosen.table';
import { tridharmaTable } from '../../../db/tables/tridharma.table';
import type { RuleCtx } from '../rule.type';
import { ruleV17bKetuaIsDtpr } from './v17b-ketua-is-dtpr.rule';

const db = getTestDb();
let prodiId: string;
let dosenId: string;
let academicYearId: string;

function ctxFor(row: Record<string, unknown>): RuleCtx {
  return { tx: db as unknown as RuleCtx['tx'], prodiId, period: undefined as unknown as ResolvedPeriod, entityType: 'tridharma', row, evidence: {}, settings: {} as RuleCtx['settings'] };
}

beforeAll(async () => {
  await seedOrganisation(db);
  await seedAcademicYears(db);
  const [prodi] = await db.select({ id: prodiTable.id }).from(prodiTable).limit(1);
  prodiId = prodi!.id;
  const [year] = await db.select({ id: academicYearTable.id }).from(academicYearTable).where(eq(academicYearTable.startYear, 2025)).limit(1);
  academicYearId = year!.id;

  await clearEntryTables();
  const [dosen] = await db.insert(dosenTable).values({ prodiId, nidn: '0401019041', nama: 'Dr. V17b' }).returning({ id: dosenTable.id });
  dosenId = dosen!.id;
});

beforeEach(async () => {
  await db.delete(dosenYearTable);
  await db.delete(tridharmaDanaTable);
  await db.delete(tridharmaDosenTable);
  await db.delete(tridharmaTable);
});

afterAll(async () => {
  await clearEntryTables();
  // The last test's own `dosenYearTable` row (not cleared by `beforeEach`, which only runs
  // before the NEXT test) must go before `dosenTable`, or the delete trips the FK.
  await db.delete(dosenYearTable);
  await db.delete(dosenTable);
});

async function insertTridharmaWithKetua(): Promise<string> {
  const [row] = await db.insert(tridharmaTable).values({ prodiId, kind: 'penelitian', judul: 'Penelitian V17b', status: 'draft' }).returning({ id: tridharmaTable.id });
  await db.insert(tridharmaDosenTable).values({ tridharmaId: row!.id, dosenId, peran: 'ketua' });
  return row!.id;
}

describe('ruleV17bKetuaIsDtpr', () => {
  it('passes when the Ketua is flagged DTPR in a funded year', async () => {
    const id = await insertTridharmaWithKetua();
    await db.insert(tridharmaDanaTable).values({ tridharmaId: id, academicYearId, amountRp: 0 });
    await db.insert(dosenYearTable).values({ dosenId, academicYearId, isDtpr: true });

    expect(await ruleV17bKetuaIsDtpr.check(ctxFor({ id }))).toBeNull();
  });

  it('warns when the Ketua is not flagged DTPR in any funded year', async () => {
    const id = await insertTridharmaWithKetua();
    await db.insert(tridharmaDanaTable).values({ tridharmaId: id, academicYearId, amountRp: 0 });
    await db.insert(dosenYearTable).values({ dosenId, academicYearId, isDtpr: false });

    expect(await ruleV17bKetuaIsDtpr.check(ctxFor({ id }))).toEqual({
      ruleId: 'V-17b',
      severity: 'warning',
      field: 'ketuaDosenId',
      message: 'Dr. V17b tidak berstatus DTPR pada tahun pendanaan.',
    });
  });

  it('is silent when the row has no funding yet', async () => {
    const id = await insertTridharmaWithKetua();
    expect(await ruleV17bKetuaIsDtpr.check(ctxFor({ id }))).toBeNull();
  });
});
