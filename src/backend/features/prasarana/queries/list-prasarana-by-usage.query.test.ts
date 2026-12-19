import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type { SessionUser } from '@shared/types/session-user.type';
import { getTestDb } from '../../../../../tests/helpers/get-test-db';
import { clearEntryTables } from '../../../../../tests/helpers/clear-entry-tables';
import { createTestUserRow } from '../../../../../tests/helpers/create-test-user-row';
import { seedAcademicYears } from '../../../db/seed/seed-academic-years';
import { seedOrganisation } from '../../../db/seed/seed-organisation';
import { academicYearTable } from '../../../db/tables/academic-year.table';
import { evidenceLinkTable } from '../../../db/tables/evidence-link.table';
import { fileTable } from '../../../db/tables/file.table';
import { lkpsPeriodTable } from '../../../db/tables/lkps-period.table';
import { prasaranaTable } from '../../../db/tables/prasarana.table';
import { prodiTable } from '../../../db/tables/prodi.table';

const { getSessionUser } = vi.hoisted(() => ({ getSessionUser: vi.fn() }));
vi.mock('../../../auth/get-session-user', () => ({ getSessionUser }));

const { listPrasaranaByUsageQuery } = await import('./list-prasarana-by-usage.query');

const db = getTestDb();
let prodiId: string;
let tsYearId: string;

function actor(id: string, roles: SessionUser['roles']): SessionUser {
  return { id, name: `User ${id}`, email: `${id}@test.local`, roles, prodiId, dosenId: null, mustChangePassword: false };
}

async function clearPeriodScopedRows(): Promise<void> {
  await db.delete(evidenceLinkTable);
  await db.delete(fileTable);
  await db.delete(prasaranaTable);
  await clearEntryTables();
}

beforeAll(async () => {
  await seedOrganisation(db);
  await seedAcademicYears(db);
  const [prodi] = await db.select({ id: prodiTable.id }).from(prodiTable).limit(1);
  prodiId = prodi!.id;
  const [ts] = await db.select({ id: academicYearTable.id }).from(academicYearTable).where(eq(academicYearTable.startYear, 2025)).limit(1);
  tsYearId = ts!.id;

  await createTestUserRow({ id: 'kaprodi-prasarana-lpu', email: 'kaprodi-prasarana-lpu@test.local', name: 'Kaprodi Prasarana LPU' });
  await createTestUserRow({ id: 'dosen-prasarana-lpu', email: 'dosen-prasarana-lpu@test.local', name: 'Dosen Prasarana LPU' });
});

beforeEach(async () => {
  await clearPeriodScopedRows();
  await db.insert(lkpsPeriodTable).values({ prodiId, tsYearId, status: 'open', createdBy: 'kaprodi-prasarana-lpu' });

  getSessionUser.mockResolvedValue(actor('kaprodi-prasarana-lpu', ['kaprodi']));
});

afterAll(clearPeriodScopedRows);

describe('listPrasaranaByUsageQuery', () => {
  it('returns an empty list with no rows', async () => {
    expect(await listPrasaranaByUsageQuery('penelitian')).toEqual([]);
  });

  it('returns only rows ticked for the requested usage, ordered Nama A–Z', async () => {
    await db.insert(prasaranaTable).values({ prodiId, nama: 'Laboratorium Basis Data', status: 'draft', usePenelitian: true });
    await db.insert(prasaranaTable).values({ prodiId, nama: 'Aula Serbaguna', status: 'draft', usePendidikan: true });
    await db.insert(prasaranaTable).values({ prodiId, nama: 'Laboratorium Jaringan', status: 'draft', usePenelitian: true, usePendidikan: true });

    const rows = await listPrasaranaByUsageQuery('penelitian');
    expect(rows.map((row) => row.nama)).toEqual(['Laboratorium Basis Data', 'Laboratorium Jaringan']);

    const pendidikanRows = await listPrasaranaByUsageQuery('pendidikan');
    expect(pendidikanRows.map((row) => row.nama)).toEqual(['Aula Serbaguna', 'Laboratorium Jaringan']);
  });

  it('counts linked evidence files', async () => {
    const [row] = await db.insert(prasaranaTable).values({ prodiId, nama: 'Laboratorium Jaringan', status: 'draft', usePenelitian: true }).returning({ id: prasaranaTable.id });
    const [file] = await db
      .insert(fileTable)
      .values({ prodiId, storageKey: 'test/bukti.pdf', originalName: 'bukti.pdf', mime: 'application/pdf', sizeBytes: 10, sha256: 'x', uploadedBy: 'kaprodi-prasarana-lpu' })
      .returning({ id: fileTable.id });
    await db.insert(evidenceLinkTable).values({ fileId: file!.id, entityType: 'prasarana', entityId: row!.id, slot: 'bukti', createdBy: 'kaprodi-prasarana-lpu' });

    const rows = await listPrasaranaByUsageQuery('penelitian');
    expect(rows[0]).toMatchObject({ evidenceCount: 1 });
  });

  it('leaves out a deleted row', async () => {
    await db.insert(prasaranaTable).values({ prodiId, nama: 'Dihapus', status: 'draft', usePenelitian: true, deletedAt: new Date() });

    expect(await listPrasaranaByUsageQuery('penelitian')).toEqual([]);
  });

  it('allows every signed-in role and turns an unauthenticated reader away', async () => {
    getSessionUser.mockResolvedValue(actor('dosen-prasarana-lpu', ['dosen']));

    await expect(listPrasaranaByUsageQuery('penelitian')).resolves.toBeDefined();

    getSessionUser.mockResolvedValue(null);
    await expect(listPrasaranaByUsageQuery('penelitian')).rejects.toThrow();
  });
});
