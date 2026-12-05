import { and, eq } from 'drizzle-orm';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { ResolvedPeriod } from '@shared/types/period.type';
import { getTestDb } from '../../../../../tests/helpers/get-test-db';
import { seedOrganisation } from '../../../db/seed/seed-organisation';
import { seedAcademicYears } from '../../../db/seed/seed-academic-years';
import { seedReferenceLists } from '../../../db/seed/seed-reference-lists';
import { academicYearTable } from '../../../db/tables/academic-year.table';
import { dosenTable } from '../../../db/tables/dosen.table';
import { dosenYearTable } from '../../../db/tables/dosen-year.table';
import { prodiTable } from '../../../db/tables/prodi.table';
import { refOptionTable } from '../../../db/tables/ref-option.table';
import type { RuleCtx } from '../rule.type';
import { ruleV07EwmpManajemenDefault } from './v07-ewmp-manajemen-default.rule';

const db = getTestDb();
let prodiId: string;
let tsYearId: string;
let dosenId: string;
let sekretarisPsId: string;

function ctxFor(row: Record<string, unknown>): RuleCtx {
  return { tx: db as unknown as RuleCtx['tx'], prodiId, period: undefined as unknown as ResolvedPeriod, entityType: 'ewmp', row, evidence: {}, settings: { ewmpSksRange: { min: 12, max: 16 } } };
}

beforeAll(async () => {
  await seedOrganisation(db);
  await seedAcademicYears(db);
  await seedReferenceLists(db);
  const [prodi] = await db.select({ id: prodiTable.id }).from(prodiTable).limit(1);
  prodiId = prodi!.id;
  const years = await db.select({ id: academicYearTable.id }).from(academicYearTable).orderBy(academicYearTable.label).limit(5);
  tsYearId = years[4]!.id;
  const [sekretarisPs] = await db.select({ id: refOptionTable.id }).from(refOptionTable).where(and(eq(refOptionTable.type, 'jabatan_struktural'), eq(refOptionTable.label, 'Sekretaris PS')));
  sekretarisPsId = sekretarisPs!.id;
});

beforeEach(async () => {
  await db.delete(dosenYearTable);
  await db.delete(dosenTable);
  const [dosen] = await db.insert(dosenTable).values({ prodiId, nidn: '0401019030', nama: 'Dr. V07' }).returning({ id: dosenTable.id });
  dosenId = dosen!.id;
});

afterAll(async () => {
  // The last test's own rows — `beforeEach` only clears them before the NEXT test, so without
  // this they leak into whatever file runs after this one (an unscoped `delete(dosenTable)`
  // elsewhere then trips the `dosen_year` FK).
  await db.delete(dosenYearTable);
  await db.delete(dosenTable);
});

describe('ruleV07EwmpManajemenDefault', () => {
  it('passes when the typed value matches the Jabatan Struktural default', async () => {
    await db.insert(dosenYearTable).values({ dosenId, academicYearId: tsYearId, jabatanStrukturalId: sekretarisPsId });

    // "Sekretaris PS" seeds to a default of 3 SKS (seed-reference-lists.ts).
    expect(await ruleV07EwmpManajemenDefault.check(ctxFor({ dosenId, academicYearId: tsYearId, sksManPtSendiri: '3' }))).toBeNull();
  });

  it('warns when the typed value departs from the jabatan default', async () => {
    await db.insert(dosenYearTable).values({ dosenId, academicYearId: tsYearId, jabatanStrukturalId: sekretarisPsId });

    expect(await ruleV07EwmpManajemenDefault.check(ctxFor({ dosenId, academicYearId: tsYearId, sksManPtSendiri: '5' }))).toEqual({
      ruleId: 'V-07',
      severity: 'warning',
      field: 'sksManPtSendiri',
      message: 'SKS manajemen 5 berbeda dari ketentuan jabatan Sekretaris PS (3 SKS).',
    });
  });

  it('is silent when the Dosen holds no Jabatan Struktural, even though the default is 0', async () => {
    await db.insert(dosenYearTable).values({ dosenId, academicYearId: tsYearId });

    expect(await ruleV07EwmpManajemenDefault.check(ctxFor({ dosenId, academicYearId: tsYearId, sksManPtSendiri: '2' }))).toBeNull();
  });

  it('leaves a missing typed value to V-01', async () => {
    await db.insert(dosenYearTable).values({ dosenId, academicYearId: tsYearId, jabatanStrukturalId: sekretarisPsId });

    expect(await ruleV07EwmpManajemenDefault.check(ctxFor({ dosenId, academicYearId: tsYearId, sksManPtSendiri: null }))).toBeNull();
  });
});
