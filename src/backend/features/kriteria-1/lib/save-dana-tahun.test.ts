import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { getTestDb } from '../../../../../tests/helpers/get-test-db';
import { clearEntryTables } from '../../../../../tests/helpers/clear-entry-tables';
import { seedAcademicYears } from '../../../db/seed/seed-academic-years';
import { seedOrganisation } from '../../../db/seed/seed-organisation';
import { academicYearTable } from '../../../db/tables/academic-year.table';
import { danaTable } from '../../../db/tables/dana.table';
import { danaTahunTable } from '../../../db/tables/dana-tahun.table';
import { prodiTable } from '../../../db/tables/prodi.table';
import { saveDanaTahun } from './save-dana-tahun';

const db = getTestDb();
let prodiId: string;
let danaId: string;
let year1: string;
let year2: string;

beforeAll(async () => {
  await seedOrganisation(db);
  await seedAcademicYears(db);
  const [prodi] = await db.select({ id: prodiTable.id }).from(prodiTable).limit(1);
  prodiId = prodi!.id;
  const years = await db.select({ id: academicYearTable.id }).from(academicYearTable).orderBy(academicYearTable.label).limit(2);
  [year1, year2] = years.map((year) => year.id) as [string, string];
});

beforeEach(async () => {
  await db.delete(danaTahunTable);
  await db.delete(danaTable);
  const [dana] = await db.insert(danaTable).values({ prodiId, kind: 'sumber', labelCustom: 'Uji', status: 'draft' }).returning({ id: danaTable.id });
  danaId = dana!.id;
});

afterAll(async () => {
  await db.delete(danaTahunTable);
  await db.delete(danaTable);
  await clearEntryTables();
});

describe('saveDanaTahun', () => {
  it('inserts the years that have a value', async () => {
    await saveDanaTahun(db, danaId, { [year1]: 5_000_000, [year2]: 0 });

    const rows = await db.select().from(danaTahunTable).where(eq(danaTahunTable.danaId, danaId));
    expect(rows).toHaveLength(2);
    expect(rows.find((row) => row.academicYearId === year1)?.amountRp).toBe(5_000_000);
    expect(rows.find((row) => row.academicYearId === year2)?.amountRp).toBe(0);
  });

  it('updates an existing year in place rather than duplicating it', async () => {
    await saveDanaTahun(db, danaId, { [year1]: 1_000_000 });
    await saveDanaTahun(db, danaId, { [year1]: 2_000_000 });

    const rows = await db.select().from(danaTahunTable).where(eq(danaTahunTable.danaId, danaId));
    expect(rows).toHaveLength(1);
    expect(rows[0]!.amountRp).toBe(2_000_000);
  });

  it('clears a year set to null, rather than storing a 0', async () => {
    await saveDanaTahun(db, danaId, { [year1]: 1_000_000 });
    await saveDanaTahun(db, danaId, { [year1]: null });

    const rows = await db.select().from(danaTahunTable).where(eq(danaTahunTable.danaId, danaId));
    expect(rows).toHaveLength(0);
  });

  it('leaves a year absent from values untouched', async () => {
    await saveDanaTahun(db, danaId, { [year1]: 1_000_000, [year2]: 2_000_000 });
    await saveDanaTahun(db, danaId, { [year1]: 3_000_000 });

    const rows = await db.select().from(danaTahunTable).where(eq(danaTahunTable.danaId, danaId));
    expect(rows).toHaveLength(2);
    expect(rows.find((row) => row.academicYearId === year2)?.amountRp).toBe(2_000_000);
  });
});
