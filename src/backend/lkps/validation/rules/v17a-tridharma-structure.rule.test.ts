import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { ResolvedPeriod } from '@shared/types/period.type';
import { getTestDb } from '../../../../../tests/helpers/get-test-db';
import { clearEntryTables } from '../../../../../tests/helpers/clear-entry-tables';
import { academicYearTable } from '../../../db/tables/academic-year.table';
import { dosenTable } from '../../../db/tables/dosen.table';
import { prodiTable } from '../../../db/tables/prodi.table';
import { seedAcademicYears } from '../../../db/seed/seed-academic-years';
import { seedOrganisation } from '../../../db/seed/seed-organisation';
import { tridharmaDanaTable } from '../../../db/tables/tridharma-dana.table';
import { tridharmaDosenTable } from '../../../db/tables/tridharma-dosen.table';
import { tridharmaTable } from '../../../db/tables/tridharma.table';
import type { RuleCtx } from '../rule.type';
import { ruleV17aTridharmaStructure } from './v17a-tridharma-structure.rule';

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
  const [dosen] = await db.insert(dosenTable).values({ prodiId, nidn: '0401019040', nama: 'Dr. V17a' }).returning({ id: dosenTable.id });
  dosenId = dosen!.id;
});

beforeEach(async () => {
  await db.delete(tridharmaDanaTable);
  await db.delete(tridharmaDosenTable);
  await db.delete(tridharmaTable);
});

afterAll(async () => {
  await clearEntryTables();
  await db.delete(dosenTable);
});

async function insertTridharma(durasiTahun: number | null): Promise<string> {
  const [row] = await db.insert(tridharmaTable).values({ prodiId, kind: 'penelitian', judul: 'Penelitian V17a', durasiTahun, status: 'draft' }).returning({ id: tridharmaTable.id });
  return row!.id;
}

describe('ruleV17aTridharmaStructure', () => {
  it('passes with exactly one Ketua, Durasi ≥ 1 and funding in at least one year', async () => {
    const id = await insertTridharma(2);
    await db.insert(tridharmaDosenTable).values({ tridharmaId: id, dosenId, peran: 'ketua' });
    await db.insert(tridharmaDanaTable).values({ tridharmaId: id, academicYearId, amountRp: 0 });

    expect(await ruleV17aTridharmaStructure.check(ctxFor({ id, durasiTahun: 2 }))).toBeNull();
  });

  it('flags a row with no funding entered in any year', async () => {
    const id = await insertTridharma(2);
    await db.insert(tridharmaDosenTable).values({ tridharmaId: id, dosenId, peran: 'ketua' });

    expect(await ruleV17aTridharmaStructure.check(ctxFor({ id, durasiTahun: 2 }))).toEqual({
      ruleId: 'V-17a',
      severity: 'error',
      field: 'pendanaan',
      message: 'Isi pendanaan untuk minimal satu tahun dalam periode.',
    });
  });

  it('flags a row with no Ketua', async () => {
    const id = await insertTridharma(2);
    await db.insert(tridharmaDanaTable).values({ tridharmaId: id, academicYearId, amountRp: 0 });

    expect(await ruleV17aTridharmaStructure.check(ctxFor({ id, durasiTahun: 2 }))).toMatchObject({ ruleId: 'V-17a', severity: 'error' });
  });

  it('flags a row with Durasi below 1', async () => {
    const id = await insertTridharma(0);
    await db.insert(tridharmaDosenTable).values({ tridharmaId: id, dosenId, peran: 'ketua' });
    await db.insert(tridharmaDanaTable).values({ tridharmaId: id, academicYearId, amountRp: 0 });

    expect(await ruleV17aTridharmaStructure.check(ctxFor({ id, durasiTahun: 0 }))).toMatchObject({ ruleId: 'V-17a', severity: 'error' });
  });
});
