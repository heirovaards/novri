import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type { SessionUser } from '@shared/types/session-user.type';
import { getTestDb } from '../../../../../tests/helpers/get-test-db';
import { clearEntryTables } from '../../../../../tests/helpers/clear-entry-tables';
import { createTestUserRow } from '../../../../../tests/helpers/create-test-user-row';
import { seedOrganisation } from '../../../db/seed/seed-organisation';
import { seedAcademicYears } from '../../../db/seed/seed-academic-years';
import { seedReferenceLists } from '../../../db/seed/seed-reference-lists';
import { academicYearTable } from '../../../db/tables/academic-year.table';
import { lkpsPeriodTable } from '../../../db/tables/lkps-period.table';
import { prodiTable } from '../../../db/tables/prodi.table';
import { refOptionTable } from '../../../db/tables/ref-option.table';
import { uppsProgramTable } from '../../../db/tables/upps-program.table';

const { getSessionUser } = vi.hoisted(() => ({ getSessionUser: vi.fn() }));
vi.mock('../../../auth/get-session-user', () => ({ getSessionUser }));

const { listProgramStudiUppsQuery } = await import('./list-program-studi-upps.query');

const db = getTestDb();
let prodiId: string;
let tsYearId: string;
let olderYearId: string;
let periodId: string;
let peringkatId: string;
let peringkatLabel: string;

function actor(id: string, roles: SessionUser['roles']): SessionUser {
  return { id, name: `User ${id}`, email: `${id}@test.local`, roles, prodiId, dosenId: null, mustChangePassword: false };
}

async function insertProgram(values: Partial<typeof uppsProgramTable.$inferInsert>): Promise<string> {
  const [row] = await db
    .insert(uppsProgramTable)
    .values({ prodiId, periodId, jenisProgram: 'Sarjana', status: 'draft', ...values })
    .returning({ id: uppsProgramTable.id });
  return row!.id;
}

async function clearPeriodScopedRows(): Promise<void> {
  await db.delete(uppsProgramTable);
  await clearEntryTables();
}

beforeAll(async () => {
  await seedOrganisation(db);
  await seedAcademicYears(db);
  await seedReferenceLists(db);
  const [prodi] = await db.select({ id: prodiTable.id }).from(prodiTable).limit(1);
  prodiId = prodi!.id;
  const years = await db.select({ id: academicYearTable.id }).from(academicYearTable).orderBy(academicYearTable.label).limit(5);
  tsYearId = years[4]!.id;
  olderYearId = years[3]!.id;
  const [peringkat] = await db.select().from(refOptionTable).where(eq(refOptionTable.type, 'peringkat_akreditasi')).limit(1);
  peringkatId = peringkat!.id;
  peringkatLabel = peringkat!.label;
  await createTestUserRow({ id: 'kaprodi-idp-lps', email: 'kaprodi-idp-lps@test.local', name: 'Kaprodi IDP LPS' });
  await createTestUserRow({ id: 'dosen-idp-lps', email: 'dosen-idp-lps@test.local', name: 'Dosen IDP LPS' });
});

beforeEach(async () => {
  await clearPeriodScopedRows();
  const [period] = await db
    .insert(lkpsPeriodTable)
    .values({ prodiId, tsYearId, status: 'open', createdBy: 'kaprodi-idp-lps' })
    .returning({ id: lkpsPeriodTable.id });
  periodId = period!.id;

  getSessionUser.mockResolvedValue(actor('kaprodi-idp-lps', ['kaprodi']));
});

afterAll(clearPeriodScopedRows);

describe('listProgramStudiUppsQuery', () => {
  it('returns an empty list with no period and with no rows', async () => {
    expect(await listProgramStudiUppsQuery()).toEqual([]);

    await clearEntryTables();
    expect(await listProgramStudiUppsQuery()).toEqual([]);
  });

  it('returns the period’s rows in entry order with their reference label', async () => {
    await insertProgram({ namaPs: 'Sistem Informasi', isSelf: true, peringkatId, createdAt: new Date('2026-01-01T00:00:00Z') });
    await insertProgram({ namaPs: 'Teknik Informatika', jumlahMahasiswaTs: 180, createdAt: new Date('2026-01-02T00:00:00Z') });

    const rows = await listProgramStudiUppsQuery();

    expect(rows.map((row) => row.namaPs)).toEqual(['Sistem Informasi', 'Teknik Informatika']);
    expect(rows[0]).toMatchObject({ isSelf: true, peringkatId, peringkatLabel, jumlahMahasiswaTs: null, status: 'draft', rowVersion: 1 });
    expect(rows[1]).toMatchObject({ isSelf: false, peringkatLabel: null, jumlahMahasiswaTs: 180 });
  });

  it('leaves out deleted rows and rows of another period', async () => {
    await insertProgram({ namaPs: 'Dihapus', deletedAt: new Date() });
    const [older] = await db
      .insert(lkpsPeriodTable)
      .values({ prodiId, tsYearId: olderYearId, status: 'locked', lockedAt: new Date(), createdBy: 'kaprodi-idp-lps' })
      .returning({ id: lkpsPeriodTable.id });
    await db.insert(uppsProgramTable).values({ prodiId, periodId: older!.id, jenisProgram: 'Sarjana', namaPs: 'Periode lain' });

    expect(await listProgramStudiUppsQuery()).toEqual([]);
  });

  it('allows every signed-in role and turns an unauthenticated reader away', async () => {
    getSessionUser.mockResolvedValue(actor('dosen-idp-lps', ['dosen']));

    await expect(listProgramStudiUppsQuery()).resolves.toBeDefined();

    getSessionUser.mockResolvedValue(null);
    await expect(listProgramStudiUppsQuery()).rejects.toThrow();
  });
});
