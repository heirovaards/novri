import { randomUUID } from 'node:crypto';
import { beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { ResolvedPeriod } from '@shared/types/period.type';
import { getTestDb } from '../../../../../tests/helpers/get-test-db';
import { seedOrganisation } from '../../../db/seed/seed-organisation';
import { seedAcademicYears } from '../../../db/seed/seed-academic-years';
import { academicYearTable } from '../../../db/tables/academic-year.table';
import { dosenTable } from '../../../db/tables/dosen.table';
import { ewmpTable } from '../../../db/tables/ewmp.table';
import { fleksibilitasTable } from '../../../db/tables/fleksibilitas.table';
import { prasaranaTable } from '../../../db/tables/prasarana.table';
import { prodiTable } from '../../../db/tables/prodi.table';
import { refOptionTable } from '../../../db/tables/ref-option.table';
import type { RuleCtx } from '../rule.type';
import { ruleV22UniqueWithinTable } from './v22-unique-within-table.rule';

const db = getTestDb();
let prodiId: string;
let dosenId: string;
let otherDosenId: string;
let yearIds: string[];

function ctxFor(entityType: RuleCtx['entityType'], row: Record<string, unknown>): RuleCtx {
  return {
    tx: db as unknown as RuleCtx['tx'],
    prodiId,
    period: undefined as unknown as ResolvedPeriod,
    entityType,
    row,
    evidence: {},
    settings: { ewmpSksRange: { min: 12, max: 16 } },
  };
}

beforeAll(async () => {
  await seedOrganisation(db);
  await seedAcademicYears(db);
  const [prodi] = await db.select({ id: prodiTable.id }).from(prodiTable).limit(1);
  prodiId = prodi!.id;
  const years = await db.select({ id: academicYearTable.id }).from(academicYearTable).orderBy(academicYearTable.label).limit(2);
  yearIds = years.map((year) => year.id);
});

beforeEach(async () => {
  await db.delete(ewmpTable);
  await db.delete(prasaranaTable);
  await db.delete(dosenTable);
  const [dosen] = await db.insert(dosenTable).values({ prodiId, nidn: `nidn-${randomUUID()}`, nama: '[Nama Dosen 1]' }).returning({ id: dosenTable.id });
  dosenId = dosen!.id;
  const [other] = await db.insert(dosenTable).values({ prodiId, nidn: `nidn-${randomUUID()}`, nama: '[Nama Dosen 2]' }).returning({ id: dosenTable.id });
  otherDosenId = other!.id;
});

describe('ruleV22UniqueWithinTable', () => {
  it('passes when no other live row shares the key', async () => {
    const [row] = await db.insert(ewmpTable).values({ prodiId, dosenId, academicYearId: yearIds[0]! }).returning({ id: ewmpTable.id });

    const violation = await ruleV22UniqueWithinTable.check(ctxFor('ewmp', { id: row!.id, dosenId, academicYearId: yearIds[0]! }));

    expect(violation).toBeNull();
  });

  it('reports a second EWMP for the same Dosen in the same year', async () => {
    await db.insert(ewmpTable).values({ prodiId, dosenId, academicYearId: yearIds[0]! });
    const [second] = await db.insert(ewmpTable).values({ prodiId, dosenId: otherDosenId, academicYearId: yearIds[0]! }).returning({ id: ewmpTable.id });

    // The second row is edited to point at the Dosen the first one already uses.
    const violation = await ruleV22UniqueWithinTable.check(ctxFor('ewmp', { id: second!.id, dosenId, academicYearId: yearIds[0]! }));

    expect(violation).toMatchObject({ ruleId: 'V-22', severity: 'error', message: 'EWMP dosen ini untuk tahun yang sama sudah ada di tabel ini.' });
  });

  it('passes for the same Dosen in a different year', async () => {
    await db.insert(ewmpTable).values({ prodiId, dosenId, academicYearId: yearIds[0]! });

    const violation = await ruleV22UniqueWithinTable.check(ctxFor('ewmp', { dosenId, academicYearId: yearIds[1]! }));

    expect(violation).toBeNull();
  });

  it('ignores a soft-deleted row, like the partial unique index does', async () => {
    await db.insert(ewmpTable).values({ prodiId, dosenId, academicYearId: yearIds[0]!, deletedAt: new Date() });

    const violation = await ruleV22UniqueWithinTable.check(ctxFor('ewmp', { dosenId, academicYearId: yearIds[0]! }));

    expect(violation).toBeNull();
  });

  it('compares a text key without case, and names the value', async () => {
    await db.insert(prasaranaTable).values({ prodiId, nama: 'Laboratorium Jaringan' });

    const violation = await ruleV22UniqueWithinTable.check(ctxFor('prasarana', { nama: 'laboratorium jaringan' }));

    expect(violation).toMatchObject({ ruleId: 'V-22', message: 'laboratorium jaringan sudah ada di tabel ini.' });
  });

  it('reports a second Fleksibilitas row with the same Bentuk Pembelajaran (Phase 11)', async () => {
    const [bentuk] = await db.insert(refOptionTable).values({ type: 'bentuk_pembelajaran', label: 'Daring', sort: 1 }).returning({ id: refOptionTable.id });
    const bentukId = bentuk!.id;
    await db.insert(fleksibilitasTable).values({ prodiId, bentukId });
    const [second] = await db.insert(fleksibilitasTable).values({ prodiId, labelCustom: 'placeholder' }).returning({ id: fleksibilitasTable.id });

    const violation = await ruleV22UniqueWithinTable.check(ctxFor('fleksibilitas', { id: second!.id, bentukId }));

    expect(violation).toMatchObject({ ruleId: 'V-22', severity: 'error', message: 'Bentuk pembelajaran ini sudah ada di tabel ini.' });

    await db.delete(fleksibilitasTable);
    await db.delete(refOptionTable);
  });

  it('does not apply to an entity outside TRD §14.3', () => {
    expect(ruleV22UniqueWithinTable.appliesTo).toEqual(expect.arrayContaining(['dana', 'fleksibilitas', 'ewmp', 'tendik_kualifikasi', 'prasarana', 'mhs_asal']));
    expect(ruleV22UniqueWithinTable.appliesTo).not.toContain('tridharma');
  });
});
