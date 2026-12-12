import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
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
import { pimpinanUnitTable } from '../../../db/tables/pimpinan-unit.table';

const { getSessionUser } = vi.hoisted(() => ({ getSessionUser: vi.fn() }));
vi.mock('../../../auth/get-session-user', () => ({ getSessionUser }));

const { listPimpinanUnitQuery } = await import('./list-pimpinan-unit.query');

const db = getTestDb();
let prodiId: string;
let tsYearId: string;
let olderYearId: string;
let periodId: string;

function actor(id: string, roles: SessionUser['roles']): SessionUser {
  return { id, name: `User ${id}`, email: `${id}@test.local`, roles, prodiId, dosenId: null, mustChangePassword: false };
}

async function insertPimpinan(values: Partial<typeof pimpinanUnitTable.$inferInsert>): Promise<string> {
  const [row] = await db.insert(pimpinanUnitTable).values({ prodiId, periodId, unitKerja: 'Fakultas', status: 'draft', ...values }).returning({ id: pimpinanUnitTable.id });
  return row!.id;
}

beforeAll(async () => {
  await seedOrganisation(db);
  await seedAcademicYears(db);
  const [prodi] = await db.select({ id: prodiTable.id }).from(prodiTable).limit(1);
  prodiId = prodi!.id;
  const years = await db.select({ id: academicYearTable.id }).from(academicYearTable).orderBy(academicYearTable.label).limit(5);
  tsYearId = years[4]!.id;
  olderYearId = years[3]!.id;
  await createTestUserRow({ id: 'kaprodi-pu1a1-l', email: 'kaprodi-pu1a1-l@test.local', name: 'Kaprodi PU1A1 L' });
  await createTestUserRow({ id: 'dosen-pu1a1-l', email: 'dosen-pu1a1-l@test.local', name: 'Dosen PU1A1 L' });
});

beforeEach(async () => {
  await db.delete(evidenceLinkTable);
  await db.delete(fileTable);
  await clearEntryTables();
  const [period] = await db.insert(lkpsPeriodTable).values({ prodiId, tsYearId, status: 'open', createdBy: 'kaprodi-pu1a1-l' }).returning({ id: lkpsPeriodTable.id });
  periodId = period!.id;

  getSessionUser.mockResolvedValue(actor('kaprodi-pu1a1-l', ['kaprodi']));
});

afterAll(async () => {
  await db.delete(evidenceLinkTable);
  await db.delete(fileTable);
  await clearEntryTables();
});

describe('listPimpinanUnitQuery', () => {
  it('returns an empty list with no period and with no rows', async () => {
    expect(await listPimpinanUnitQuery()).toEqual([]);

    await clearEntryTables();
    expect(await listPimpinanUnitQuery()).toEqual([]);
  });

  it('returns the period’s rows in creation order, with a Bukti count', async () => {
    const first = await insertPimpinan({ unitKerja: 'Fakultas', namaKetua: 'Dr. A', createdAt: new Date('2026-01-01T00:00:00Z') });
    await insertPimpinan({ unitKerja: 'Program Studi', namaKetua: 'Dr. B', createdAt: new Date('2026-01-02T00:00:00Z') });

    const [file] = await db.insert(fileTable).values({ prodiId, storageKey: 'test/lampiran.pdf', originalName: 'lampiran.pdf', mime: 'application/pdf', sizeBytes: 10, sha256: 'x', uploadedBy: 'kaprodi-pu1a1-l' }).returning({ id: fileTable.id });
    await db.insert(evidenceLinkTable).values({ fileId: file!.id, entityType: 'pimpinan_unit', entityId: first, slot: 'bukti', createdBy: 'kaprodi-pu1a1-l' });

    const rows = await listPimpinanUnitQuery();

    expect(rows.map((row) => row.unitKerja)).toEqual(['Fakultas', 'Program Studi']);
    expect(rows[0]).toMatchObject({ namaKetua: 'Dr. A', buktiCount: 1, status: 'draft', rowVersion: 1 });
    expect(rows[1]).toMatchObject({ namaKetua: 'Dr. B', buktiCount: 0 });
  });

  it('leaves out deleted rows and rows of another period', async () => {
    await insertPimpinan({ unitKerja: 'Dihapus', deletedAt: new Date() });
    const [older] = await db.insert(lkpsPeriodTable).values({ prodiId, tsYearId: olderYearId, status: 'locked', lockedAt: new Date(), createdBy: 'kaprodi-pu1a1-l' }).returning({ id: lkpsPeriodTable.id });
    await db.insert(pimpinanUnitTable).values({ prodiId, periodId: older!.id, unitKerja: 'Periode lain' });

    expect(await listPimpinanUnitQuery()).toEqual([]);
  });

  it('allows every signed-in role and turns an unauthenticated reader away', async () => {
    getSessionUser.mockResolvedValue(actor('dosen-pu1a1-l', ['dosen']));

    await expect(listPimpinanUnitQuery()).resolves.toBeDefined();

    getSessionUser.mockResolvedValue(null);
    await expect(listPimpinanUnitQuery()).rejects.toThrow();
  });
});
