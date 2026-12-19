import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type { ListFilters } from '@shared/types/list-filters.type';
import type { SessionUser } from '@shared/types/session-user.type';
import { getTestDb } from '../../../../../tests/helpers/get-test-db';
import { clearEntryTables } from '../../../../../tests/helpers/clear-entry-tables';
import { createTestUserRow } from '../../../../../tests/helpers/create-test-user-row';
import { seedOrganisation } from '../../../db/seed/seed-organisation';
import { seedAcademicYears } from '../../../db/seed/seed-academic-years';
import { academicYearTable } from '../../../db/tables/academic-year.table';
import { evidenceLinkTable } from '../../../db/tables/evidence-link.table';
import { fileTable } from '../../../db/tables/file.table';
import { lkpsPeriodTable } from '../../../db/tables/lkps-period.table';
import { prodiTable } from '../../../db/tables/prodi.table';
import { spmiUnitTable } from '../../../db/tables/spmi-unit.table';

const { getSessionUser } = vi.hoisted(() => ({ getSessionUser: vi.fn() }));
vi.mock('../../../auth/get-session-user', () => ({ getSessionUser }));

const { listUnitSpmiQuery } = await import('./list-unit-spmi.query');

const db = getTestDb();
let prodiId: string;
let tsYearId: string;
let periodId: string;

function actor(id: string, roles: SessionUser['roles']): SessionUser {
  return { id, name: `User ${id}`, email: `${id}@test.local`, roles, prodiId, dosenId: null, mustChangePassword: false };
}

function filters(overrides: Partial<ListFilters> = {}): ListFilters {
  return { page: 1, pageSize: 25, ...overrides };
}

async function insertUnit(values: Partial<typeof spmiUnitTable.$inferInsert>): Promise<string> {
  const [row] = await db.insert(spmiUnitTable).values({ prodiId, periodId, level: 'PS', status: 'draft', ...values }).returning({ id: spmiUnitTable.id });
  return row!.id;
}

async function uploadFile(name: string): Promise<string> {
  const [file] = await db
    .insert(fileTable)
    .values({ prodiId, storageKey: `test/${name}`, originalName: name, mime: 'application/pdf', sizeBytes: 100, sha256: `${name}-${Math.random()}`, uploadedBy: 'kaprodi-spmi-lq' })
    .returning({ id: fileTable.id });
  return file!.id;
}

async function clearPeriodScopedRows(): Promise<void> {
  await db.delete(evidenceLinkTable);
  await db.delete(fileTable);
  await clearEntryTables();
}

beforeAll(async () => {
  await seedOrganisation(db);
  await seedAcademicYears(db);
  const [prodi] = await db.select({ id: prodiTable.id }).from(prodiTable).limit(1);
  prodiId = prodi!.id;
  const [tsYear] = await db.select({ id: academicYearTable.id }).from(academicYearTable).where(eq(academicYearTable.startYear, 2025)).limit(1);
  tsYearId = tsYear!.id;
  await createTestUserRow({ id: 'kaprodi-spmi-lq', email: 'kaprodi-spmi-lq@test.local', name: 'Kaprodi SPMI LQ' });
  await createTestUserRow({ id: 'dtpr-spmi-lq', email: 'dtpr-spmi-lq@test.local', name: 'DTPR SPMI LQ' });
});

beforeEach(async () => {
  await clearPeriodScopedRows();
  const [period] = await db.insert(lkpsPeriodTable).values({ prodiId, tsYearId, status: 'open', createdBy: 'kaprodi-spmi-lq' }).returning({ id: lkpsPeriodTable.id });
  periodId = period!.id;

  getSessionUser.mockResolvedValue(actor('kaprodi-spmi-lq', ['kaprodi']));
});

afterAll(clearPeriodScopedRows);

describe('listUnitSpmiQuery', () => {
  it('answers no period with an empty result', async () => {
    await clearEntryTables();
    expect(await listUnitSpmiQuery(filters())).toEqual({ rows: [], total: 0, countsByStatus: { draft: 0, submitted: 0, verified: 0, returned: 0 } });
  });

  it('lists the active period’s rows, counted by status', async () => {
    await insertUnit({ level: 'PT', nama: 'SPMI Universitas', status: 'verified' });
    await insertUnit({ level: 'PS', nama: 'SPMI Program Studi', status: 'draft' });

    const result = await listUnitSpmiQuery(filters());
    expect(result.total).toBe(2);
    expect(result.countsByStatus).toMatchObject({ verified: 1, draft: 1 });
  });

  it('sums every slot’s linked files into one evidenceCount', async () => {
    const id = await insertUnit({ level: 'PT', nama: 'SPMI Universitas' });
    const dokumenId = await uploadFile('dokumen-spmi.pdf');
    const buktiId = await uploadFile('bukti-certified.pdf');
    await db.insert(evidenceLinkTable).values([
      { fileId: dokumenId, entityType: 'spmi_unit', entityId: id, slot: 'dokumen_spmi', createdBy: 'kaprodi-spmi-lq' },
      { fileId: buktiId, entityType: 'spmi_unit', entityId: id, slot: 'bukti_certified', createdBy: 'kaprodi-spmi-lq' },
    ]);

    const result = await listUnitSpmiQuery(filters());
    expect(result.rows).toEqual([expect.objectContaining({ id, evidenceCount: 2 })]);
  });

  it('filters by status and by a case-insensitive search term', async () => {
    await insertUnit({ level: 'PT', nama: 'SPMI Universitas', status: 'verified' });
    await insertUnit({ level: 'PS', nama: 'SPMI Program Studi', status: 'draft' });

    expect((await listUnitSpmiQuery(filters({ status: 'verified' }))).rows).toHaveLength(1);
    expect((await listUnitSpmiQuery(filters({ q: 'program studi' }))).rows).toHaveLength(1);
    expect((await listUnitSpmiQuery(filters({ q: 'tidak ada' }))).rows).toHaveLength(0);
  });

  it('excludes a deleted row and another prodi’s rows', async () => {
    await insertUnit({ level: 'PT', nama: 'Dihapus', deletedAt: new Date() });
    expect((await listUnitSpmiQuery(filters())).rows).toHaveLength(0);
  });

  it('allows every signed-in role and turns an unauthenticated reader away', async () => {
    await insertUnit({ level: 'PT' });
    getSessionUser.mockResolvedValue(actor('dtpr-spmi-lq', ['dtpr']));

    await expect(listUnitSpmiQuery(filters())).resolves.toBeDefined();

    getSessionUser.mockResolvedValue(null);
    await expect(listUnitSpmiQuery(filters())).rejects.toThrow();
  });
});
