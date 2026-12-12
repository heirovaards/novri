import { randomUUID } from 'node:crypto';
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

const { getProgramStudiUppsQuery } = await import('./get-program-studi-upps.query');

const db = getTestDb();
let prodiId: string;
let tsYearId: string;
let periodId: string;
let peringkatId: string;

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
  const [peringkat] = await db.select({ id: refOptionTable.id }).from(refOptionTable).where(eq(refOptionTable.type, 'peringkat_akreditasi')).limit(1);
  peringkatId = peringkat!.id;
  await createTestUserRow({ id: 'kaprodi-idp-gps', email: 'kaprodi-idp-gps@test.local', name: 'Kaprodi IDP GPS' });
  await createTestUserRow({ id: 'dosen-idp-gps', email: 'dosen-idp-gps@test.local', name: 'Dosen IDP GPS' });
});

beforeEach(async () => {
  await clearPeriodScopedRows();
  const [period] = await db
    .insert(lkpsPeriodTable)
    .values({ prodiId, tsYearId, status: 'open', createdBy: 'kaprodi-idp-gps' })
    .returning({ id: lkpsPeriodTable.id });
  periodId = period!.id;

  getSessionUser.mockResolvedValue(actor('kaprodi-idp-gps', ['kaprodi']));
});

afterAll(clearPeriodScopedRows);

describe('getProgramStudiUppsQuery', () => {
  it('returns the row the form has to fill', async () => {
    const id = await insertProgram({
      namaPs: 'Teknik Informatika',
      peringkatId,
      skNomor: '[Nomor SK]',
      skTanggal: '2020-01-10',
      tanggalKadaluarsa: '2025-01-10',
      jumlahMahasiswaTs: 180,
      status: 'returned',
      returnNote: 'Tanggal SK belum sesuai.',
    });

    expect(await getProgramStudiUppsQuery(id)).toEqual({
      id,
      jenisProgram: 'Sarjana',
      namaPs: 'Teknik Informatika',
      peringkatId,
      skNomor: '[Nomor SK]',
      skTanggal: '2020-01-10',
      tanggalKadaluarsa: '2025-01-10',
      isSelf: false,
      jumlahMahasiswaTs: 180,
      status: 'returned',
      rowVersion: 1,
      returnNote: 'Tanggal SK belum sesuai.',
    });
  });

  it('returns null for an unknown and for a deleted row', async () => {
    expect(await getProgramStudiUppsQuery(randomUUID())).toBeNull();

    const id = await insertProgram({ namaPs: 'Dihapus', deletedAt: new Date() });
    expect(await getProgramStudiUppsQuery(id)).toBeNull();
  });

  it('answers for a row of a locked period, since its screens stay readable', async () => {
    const id = await insertProgram({ namaPs: 'Teknik Informatika' });
    await db.update(lkpsPeriodTable).set({ status: 'locked', lockedAt: new Date() }).where(eq(lkpsPeriodTable.id, periodId));

    expect(await getProgramStudiUppsQuery(id)).toMatchObject({ id });
  });

  it('allows every signed-in role and turns an unauthenticated reader away', async () => {
    const id = await insertProgram({ namaPs: 'Teknik Informatika' });
    getSessionUser.mockResolvedValue(actor('dosen-idp-gps', ['dosen']));

    await expect(getProgramStudiUppsQuery(id)).resolves.toBeDefined();

    getSessionUser.mockResolvedValue(null);
    await expect(getProgramStudiUppsQuery(id)).rejects.toThrow();
  });
});
