import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type { SessionUser } from '@shared/types/session-user.type';
import { getTestDb } from '../../../../../tests/helpers/get-test-db';
import { clearEntryTables } from '../../../../../tests/helpers/clear-entry-tables';
import { createTestUserRow } from '../../../../../tests/helpers/create-test-user-row';
import { seedOrganisation } from '../../../db/seed/seed-organisation';
import { seedAcademicYears } from '../../../db/seed/seed-academic-years';
import { prodiTable } from '../../../db/tables/prodi.table';
import { academicYearTable } from '../../../db/tables/academic-year.table';
import { lkpsPeriodTable } from '../../../db/tables/lkps-period.table';
import { dosenTable } from '../../../db/tables/dosen.table';
import { ewmpTable } from '../../../db/tables/ewmp.table';
import { pimpinanUnitTable } from '../../../db/tables/pimpinan-unit.table';

const { getSessionUser } = vi.hoisted(() => ({ getSessionUser: vi.fn() }));
vi.mock('../../../auth/get-session-user', () => ({ getSessionUser }));

const { listVerificationQueueQuery } = await import('./list-verification-queue.query');

const db = getTestDb();
let prodiId: string;
let tsYearId: string;
let periodId: string;
let dosenId: string;

function actor(id: string, roles: SessionUser['roles'], dosen: string | null = null): SessionUser {
  return { id, name: `User ${id}`, email: `${id}@test.local`, roles, prodiId: 'unused', dosenId: dosen, mustChangePassword: false };
}

const defaults = { page: 1, pageSize: 25 } as const;

async function insertPimpinan(values: Partial<typeof pimpinanUnitTable.$inferInsert> = {}): Promise<string> {
  const [row] = await db
    .insert(pimpinanUnitTable)
    .values({ prodiId, periodId, unitKerja: 'UPPS', namaKetua: 'Ketua A', status: 'submitted', submittedAt: new Date(), submittedBy: 'kaprodi-q', ...values })
    .returning({ id: pimpinanUnitTable.id });
  return row!.id;
}

async function insertEwmp(values: Partial<typeof ewmpTable.$inferInsert> = {}): Promise<string> {
  const [row] = await db
    .insert(ewmpTable)
    .values({ prodiId, dosenId, academicYearId: tsYearId, ownerDosenId: dosenId, status: 'submitted', submittedAt: new Date(), submittedBy: 'dtpr-q', ...values })
    .returning({ id: ewmpTable.id });
  return row!.id;
}

beforeAll(async () => {
  await seedOrganisation(db);
  await seedAcademicYears(db);
  const [prodi] = await db.select({ id: prodiTable.id }).from(prodiTable).limit(1);
  prodiId = prodi!.id;
  // Not the earliest year: resolvePeriodYears needs TS-1, TS-2 and TS-3 behind the anchor.
  const years = await db.select({ id: academicYearTable.id }).from(academicYearTable).orderBy(academicYearTable.label).limit(5);
  tsYearId = years[4]!.id;
  await createTestUserRow({ id: 'kaprodi-q', email: 'kaprodi-q@test.local', name: 'Kaprodi Q' });
  await createTestUserRow({ id: 'dtpr-q', email: 'dtpr-q@test.local', name: 'DTPR Q' });
});

beforeEach(async () => {
  await db.delete(ewmpTable);
  await db.delete(pimpinanUnitTable);
  await db.delete(dosenTable);
  await clearEntryTables();

  const [period] = await db.insert(lkpsPeriodTable).values({ prodiId, tsYearId, status: 'open', createdBy: 'kaprodi-q' }).returning({ id: lkpsPeriodTable.id });
  periodId = period!.id;
  const [dosen] = await db.insert(dosenTable).values({ prodiId, nidn: '0401019001', nama: 'Dr. Siti' }).returning({ id: dosenTable.id });
  dosenId = dosen!.id;

  getSessionUser.mockResolvedValue(actor('kaprodi-q', ['kaprodi']));
});

// Clearing only in beforeEach leaves the last test's rows behind, and every later file that
// deletes lkps_period then dies on a live FK — in files this one never touched.
afterAll(async () => {
  await db.delete(ewmpTable);
  await db.delete(pimpinanUnitTable);
  await db.delete(dosenTable);
  await clearEntryTables();
});

describe('listVerificationQueueQuery', () => {
  it('lists submitted entries across entities and leaves every other status out', async () => {
    await insertPimpinan();
    await insertEwmp();
    await insertPimpinan({ unitKerja: 'PS', status: 'draft', submittedAt: null, submittedBy: null });
    await insertPimpinan({ unitKerja: 'Fakultas', status: 'verified' });

    const { rows, total } = await listVerificationQueueQuery(defaults);

    expect(total).toBe(2);
    expect(rows.map((row) => row.entityType).sort()).toEqual(['ewmp', 'pimpinan_unit']);
  });

  it('carries what FR-09 AC1 and the bulk bar need on every row', async () => {
    await insertEwmp();

    const { rows } = await listVerificationQueueQuery(defaults);

    expect(rows[0]).toMatchObject({
      entityType: 'ewmp',
      rowVersion: 1,
      tableCodes: ['1.A.4'],
      criterion: 1,
      ownerName: 'Dr. Siti',
      warningCount: 0,
      route: '/kriteria-1/ewmp',
    });
    expect(rows[0]?.summary).toContain('Dr. Siti');
    expect(rows[0]?.ageDays).toBe(0);
  });

  it('names the submitter as owner when the entity has no personal owner', async () => {
    await insertPimpinan();

    const { rows } = await listVerificationQueueQuery(defaults);

    expect(rows[0]?.ownerName).toBe('Kaprodi Q');
  });

  it('excludes soft-deleted rows', async () => {
    const id = await insertPimpinan();
    await db.update(pimpinanUnitTable).set({ deletedAt: new Date() }).where(eq(pimpinanUnitTable.id, id));

    expect((await listVerificationQueueQuery(defaults)).total).toBe(0);
  });

  it('filters by table code', async () => {
    await insertPimpinan();
    await insertEwmp();

    const { rows, total } = await listVerificationQueueQuery({ ...defaults, tableCode: '1.A.4' });

    expect(total).toBe(1);
    expect(rows[0]?.entityType).toBe('ewmp');
  });

  it('filters by criterion', async () => {
    await insertPimpinan();
    await insertEwmp();

    expect((await listVerificationQueueQuery({ ...defaults, criterion: 1 })).total).toBe(2);
    expect((await listVerificationQueueQuery({ ...defaults, criterion: 3 })).total).toBe(0);
  });

  it('filters by owner', async () => {
    await insertPimpinan();
    await insertEwmp();

    const { rows, total } = await listVerificationQueueQuery({ ...defaults, ownerDosenId: dosenId });

    expect(total).toBe(1);
    expect(rows[0]?.entityType).toBe('ewmp');
  });

  it('filters by age', async () => {
    await insertPimpinan({ submittedAt: new Date(Date.now() - 5 * 24 * 60 * 60 * 1000) });
    await insertEwmp();

    const { rows, total } = await listVerificationQueueQuery({ ...defaults, olderThan3Days: true });

    expect(total).toBe(1);
    expect(rows[0]?.ageDays).toBe(5);
  });

  it('filters by warning presence and counts the notes', async () => {
    await insertPimpinan();
    await insertEwmp({ warningNotes: { 'V-06': 'Beban memang tinggi semester ini.' } });

    const { rows, total } = await listVerificationQueueQuery({ ...defaults, withWarnings: true });

    expect(total).toBe(1);
    expect(rows[0]).toMatchObject({ entityType: 'ewmp', warningCount: 1 });
  });

  it('sorts oldest submission first and paginates', async () => {
    await insertPimpinan({ unitKerja: 'Lama', submittedAt: new Date(Date.now() - 4 * 24 * 60 * 60 * 1000) });
    await insertPimpinan({ unitKerja: 'Baru', submittedAt: new Date() });

    const firstPage = await listVerificationQueueQuery({ ...defaults, pageSize: 25, page: 1 });
    expect(firstPage.rows.map((row) => row.summary)).toEqual(['Lama · Ketua A', 'Baru · Ketua A']);

    const paged = await listVerificationQueueQuery({ page: 2, pageSize: 25 });
    expect(paged).toMatchObject({ rows: [], total: 2 });
  });

  it('offers a facet per table and per DTPR owner actually in the queue', async () => {
    await insertPimpinan();
    await insertEwmp();

    const { facets } = await listVerificationQueueQuery(defaults);

    expect(facets.tables).toEqual([
      { code: '1.A.1', title: 'Pimpinan dan Tupoksi UPPS dan PS' },
      { code: '1.A.4', title: 'Rata-rata Beban DTPR per semester (EWMP) pada TS' },
    ]);
    // Only the DTPR-owned row: the filter is by ownerDosenId, and pimpinan_unit has no owner.
    expect(facets.owners).toEqual([{ id: dosenId, name: 'Dr. Siti' }]);
  });

  it('keeps the facets whole while a table or owner filter is applied', async () => {
    await insertPimpinan();
    await insertEwmp();

    const filtered = await listVerificationQueueQuery({ ...defaults, tableCode: '1.A.4' });

    expect(filtered.total).toBe(1);
    // Both tables still offered, or the select would collapse to its own current value.
    expect(filtered.facets.tables.map((table) => table.code)).toEqual(['1.A.1', '1.A.4']);

    const byOwner = await listVerificationQueueQuery({ ...defaults, ownerDosenId: dosenId });
    expect(byOwner.total).toBe(1);
    expect(byOwner.facets.tables.map((table) => table.code)).toEqual(['1.A.1', '1.A.4']);
  });

  it('narrows the facets with the criterion, age and warning filters, which are not self-defeating', async () => {
    await insertPimpinan();
    await insertEwmp({ warningNotes: { 'V-06': 'Beban memang tinggi semester ini.' } });

    const { facets } = await listVerificationQueueQuery({ ...defaults, withWarnings: true });

    expect(facets.tables.map((table) => table.code)).toEqual(['1.A.4']);
    expect(facets.owners).toEqual([{ id: dosenId, name: 'Dr. Siti' }]);
  });

  it('returns nothing when there is no period at all', async () => {
    await insertPimpinan();
    await db.delete(ewmpTable);
    await db.delete(pimpinanUnitTable);
    await clearEntryTables();

    expect(await listVerificationQueueQuery(defaults)).toEqual({ rows: [], total: 0, facets: { tables: [], owners: [] } });
  });

  it('still lists a locked period, which is read-only but not invisible', async () => {
    await insertPimpinan();
    await db.update(lkpsPeriodTable).set({ status: 'locked', lockedAt: new Date() }).where(eq(lkpsPeriodTable.id, periodId));

    expect((await listVerificationQueueQuery(defaults)).total).toBe(1);
  });
});
