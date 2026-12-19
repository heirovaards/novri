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
import { tendikKualifikasiTable } from '../../../db/tables/tendik-kualifikasi.table';

const { getSessionUser } = vi.hoisted(() => ({ getSessionUser: vi.fn() }));
vi.mock('../../../auth/get-session-user', () => ({ getSessionUser }));

const { listKualifikasiTendikQuery } = await import('./list-kualifikasi-tendik.query');

const db = getTestDb();
let prodiId: string;
let tsYearId: string;
let olderYearId: string;
let pustakawanId: string;
let laboranId: string;
let administrasiId: string;

function actor(id: string, roles: SessionUser['roles']): SessionUser {
  return { id, name: `User ${id}`, email: `${id}@test.local`, roles, prodiId, dosenId: null, mustChangePassword: false };
}

async function insertRow(values: Partial<typeof tendikKualifikasiTable.$inferInsert>): Promise<string> {
  const [row] = await db
    .insert(tendikKualifikasiTable)
    .values({ prodiId, academicYearId: tsYearId, jenisId: pustakawanId, status: 'draft', ...values })
    .returning({ id: tendikKualifikasiTable.id });
  return row!.id;
}

async function clearPeriodScopedRows(): Promise<void> {
  await db.delete(tendikKualifikasiTable);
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
  const options = await db.select({ id: refOptionTable.id, label: refOptionTable.label }).from(refOptionTable).where(eq(refOptionTable.type, 'jenis_tendik'));
  pustakawanId = options.find((option) => option.label === 'Pustakawan')!.id;
  laboranId = options.find((option) => option.label === 'Laboran/Teknisi')!.id;
  administrasiId = options.find((option) => option.label === 'Administrasi')!.id;
  await createTestUserRow({ id: 'kaprodi-tendik-lq', email: 'kaprodi-tendik-lq@test.local', name: 'Kaprodi Tendik LQ' });
  await createTestUserRow({ id: 'dosen-tendik-lq', email: 'dosen-tendik-lq@test.local', name: 'Dosen Tendik LQ' });
});

beforeEach(async () => {
  await clearPeriodScopedRows();
  await db.insert(lkpsPeriodTable).values({ prodiId, tsYearId, status: 'open', createdBy: 'kaprodi-tendik-lq' });

  getSessionUser.mockResolvedValue(actor('kaprodi-tendik-lq', ['kaprodi']));
});

afterAll(clearPeriodScopedRows);

describe('listKualifikasiTendikQuery', () => {
  it('returns an empty list with no period and with no rows', async () => {
    expect(await listKualifikasiTendikQuery()).toEqual([]);

    await clearEntryTables();
    expect(await listKualifikasiTendikQuery()).toEqual([]);
  });

  it('returns the TS year’s rows in jenis_tendik sort order, not insertion order', async () => {
    await insertRow({ jenisId: administrasiId, nS1: 2, unitKerja: 'Tata Usaha' });
    await insertRow({ jenisId: pustakawanId, nS2: 1, unitKerja: 'Perpustakaan' });

    const rows = await listKualifikasiTendikQuery();

    expect(rows.map((row) => row.jenisLabel)).toEqual(['Pustakawan', 'Administrasi']);
    expect(rows[0]).toMatchObject({ jenisId: pustakawanId, nS2: 1, unitKerja: 'Perpustakaan', status: 'draft', rowVersion: 1, buktiCount: 0 });
  });

  it('leaves out deleted rows and rows of another year', async () => {
    await insertRow({ unitKerja: 'Dihapus', deletedAt: new Date() });
    await insertRow({ jenisId: laboranId, academicYearId: olderYearId, unitKerja: 'Tahun lain' });

    expect(await listKualifikasiTendikQuery()).toEqual([]);
  });

  it('allows every signed-in role and turns an unauthenticated reader away', async () => {
    getSessionUser.mockResolvedValue(actor('dosen-tendik-lq', ['dosen']));

    await expect(listKualifikasiTendikQuery()).resolves.toBeDefined();

    getSessionUser.mockResolvedValue(null);
    await expect(listKualifikasiTendikQuery()).rejects.toThrow();
  });
});
