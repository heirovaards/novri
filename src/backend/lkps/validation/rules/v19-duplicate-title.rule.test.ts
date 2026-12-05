import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { ResolvedPeriod } from '@shared/types/period.type';
import { getTestDb } from '../../../../../tests/helpers/get-test-db';
import { clearEntryTables } from '../../../../../tests/helpers/clear-entry-tables';
import { academicYearTable } from '../../../db/tables/academic-year.table';
import { dosenTable } from '../../../db/tables/dosen.table';
import { prodiTable } from '../../../db/tables/prodi.table';
import { publikasiTable } from '../../../db/tables/publikasi.table';
import { seedAcademicYears } from '../../../db/seed/seed-academic-years';
import { seedOrganisation } from '../../../db/seed/seed-organisation';
import { tridharmaTable } from '../../../db/tables/tridharma.table';
import type { RuleCtx } from '../rule.type';
import { ruleV19DuplicateTitle } from './v19-duplicate-title.rule';

const db = getTestDb();
let prodiId: string;
let dosenId: string;
let otherDosenId: string;
let academicYearId: string;

function ctxFor(entityType: RuleCtx['entityType'], row: Record<string, unknown>): RuleCtx {
  return { tx: db as unknown as RuleCtx['tx'], prodiId, period: undefined as unknown as ResolvedPeriod, entityType, row, evidence: {}, settings: {} as RuleCtx['settings'] };
}

beforeAll(async () => {
  await seedOrganisation(db);
  await seedAcademicYears(db);
  const [prodi] = await db.select({ id: prodiTable.id }).from(prodiTable).limit(1);
  prodiId = prodi!.id;
  const [year] = await db.select({ id: academicYearTable.id }).from(academicYearTable).where(eq(academicYearTable.startYear, 2025)).limit(1);
  academicYearId = year!.id;

  await clearEntryTables();
  const [dosen] = await db.insert(dosenTable).values({ prodiId, nidn: '0401019042', nama: 'Dr. V19 Own' }).returning({ id: dosenTable.id });
  const [other] = await db.insert(dosenTable).values({ prodiId, nidn: '0401019043', nama: 'Dr. V19 Other' }).returning({ id: dosenTable.id });
  dosenId = dosen!.id;
  otherDosenId = other!.id;
});

beforeEach(async () => {
  await db.delete(publikasiTable);
  await db.delete(tridharmaTable);
});

afterAll(async () => {
  await clearEntryTables();
  await db.delete(dosenTable);
});

describe('ruleV19DuplicateTitle', () => {
  it('warns when another live row of the same table has the same title (case/space-insensitive) and owner', async () => {
    await db.insert(tridharmaTable).values({ prodiId, kind: 'penelitian', judul: 'Analisis   Data  Besar', ownerDosenId: dosenId, status: 'verified' });
    const [current] = await db.insert(tridharmaTable).values({ prodiId, kind: 'penelitian', judul: 'analisis data besar', ownerDosenId: dosenId, status: 'draft' }).returning({ id: tridharmaTable.id });

    expect(await ruleV19DuplicateTitle.check(ctxFor('tridharma', { id: current!.id, judul: 'analisis data besar', ownerDosenId: dosenId, kind: 'penelitian' }))).toEqual({
      ruleId: 'V-19',
      severity: 'warning',
      field: 'judul',
      message: 'Judul yang sama sudah tercatat atas nama Dr. V19 Own.',
    });
  });

  it('does not match a row of a different kind (different official table)', async () => {
    await db.insert(tridharmaTable).values({ prodiId, kind: 'pkm', judul: 'Analisis Data Besar', ownerDosenId: dosenId, status: 'verified' });
    const [current] = await db.insert(tridharmaTable).values({ prodiId, kind: 'penelitian', judul: 'Analisis Data Besar', ownerDosenId: dosenId, status: 'draft' }).returning({ id: tridharmaTable.id });

    expect(await ruleV19DuplicateTitle.check(ctxFor('tridharma', { id: current!.id, judul: 'Analisis Data Besar', ownerDosenId: dosenId, kind: 'penelitian' }))).toBeNull();
  });

  it('does not match the same title under a different owner', async () => {
    await db.insert(tridharmaTable).values({ prodiId, kind: 'penelitian', judul: 'Analisis Data Besar', ownerDosenId: otherDosenId, status: 'verified' });
    const [current] = await db.insert(tridharmaTable).values({ prodiId, kind: 'penelitian', judul: 'Analisis Data Besar', ownerDosenId: dosenId, status: 'draft' }).returning({ id: tridharmaTable.id });

    expect(await ruleV19DuplicateTitle.check(ctxFor('tridharma', { id: current!.id, judul: 'Analisis Data Besar', ownerDosenId: dosenId, kind: 'penelitian' }))).toBeNull();
  });

  it('applies to Publikasi too', async () => {
    await db.insert(publikasiTable).values({ prodiId, dosenId, judul: 'Riset Energi Terbarukan', academicYearId, ownerDosenId: dosenId, status: 'verified' });
    const [current] = await db.insert(publikasiTable).values({ prodiId, dosenId, judul: 'Riset Energi Terbarukan', academicYearId, ownerDosenId: dosenId, status: 'draft' }).returning({ id: publikasiTable.id });

    expect(await ruleV19DuplicateTitle.check(ctxFor('publikasi', { id: current!.id, judul: 'Riset Energi Terbarukan', ownerDosenId: dosenId }))).toMatchObject({ ruleId: 'V-19', severity: 'warning' });
  });

  it('is silent with no title yet', async () => {
    const [current] = await db.insert(tridharmaTable).values({ prodiId, kind: 'penelitian', ownerDosenId: dosenId, status: 'draft' }).returning({ id: tridharmaTable.id });
    expect(await ruleV19DuplicateTitle.check(ctxFor('tridharma', { id: current!.id, judul: null, ownerDosenId: dosenId }))).toBeNull();
  });
});
