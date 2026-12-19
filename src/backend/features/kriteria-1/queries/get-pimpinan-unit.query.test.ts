import { randomUUID } from 'node:crypto';
import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type { SessionUser } from '@shared/types/session-user.type';
import { getTestDb } from '../../../../../tests/helpers/get-test-db';
import { clearEntryTables } from '../../../../../tests/helpers/clear-entry-tables';
import { createTestUserRow } from '../../../../../tests/helpers/create-test-user-row';
import { seedOrganisation } from '../../../db/seed/seed-organisation';
import { seedAcademicYears } from '../../../db/seed/seed-academic-years';
import { academicYearTable } from '../../../db/tables/academic-year.table';
import { lkpsPeriodTable } from '../../../db/tables/lkps-period.table';
import { prodiTable } from '../../../db/tables/prodi.table';
import { pimpinanUnitTable } from '../../../db/tables/pimpinan-unit.table';

const { getSessionUser } = vi.hoisted(() => ({ getSessionUser: vi.fn() }));
vi.mock('../../../auth/get-session-user', () => ({ getSessionUser }));

const { getPimpinanUnitQuery } = await import('./get-pimpinan-unit.query');

const db = getTestDb();
let prodiId: string;
let tsYearId: string;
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
  const [tsYear] = await db.select({ id: academicYearTable.id }).from(academicYearTable).where(eq(academicYearTable.startYear, 2025)).limit(1);
  tsYearId = tsYear!.id;
  await createTestUserRow({ id: 'kaprodi-pu1a1-g', email: 'kaprodi-pu1a1-g@test.local', name: 'Kaprodi PU1A1 G' });
  await createTestUserRow({ id: 'dosen-pu1a1-g', email: 'dosen-pu1a1-g@test.local', name: 'Dosen PU1A1 G' });
});

beforeEach(async () => {
  await clearEntryTables();
  const [period] = await db.insert(lkpsPeriodTable).values({ prodiId, tsYearId, status: 'open', createdBy: 'kaprodi-pu1a1-g' }).returning({ id: lkpsPeriodTable.id });
  periodId = period!.id;

  getSessionUser.mockResolvedValue(actor('kaprodi-pu1a1-g', ['kaprodi']));
});

afterAll(clearEntryTables);

describe('getPimpinanUnitQuery', () => {
  it('returns the row the form has to fill', async () => {
    const id = await insertPimpinan({
      unitKerja: 'Program Studi',
      namaKetua: 'Dr. Ketua',
      periodeJabatan: '2023–2027',
      pendidikanTerakhir: 'S3',
      jabatanFungsional: 'Lektor',
      tupoksi: 'Memimpin program studi.',
      status: 'returned',
      returnNote: 'Periode jabatan belum sesuai.',
    });

    expect(await getPimpinanUnitQuery(id)).toEqual({
      id,
      unitKerja: 'Program Studi',
      dosenId: null,
      namaKetua: 'Dr. Ketua',
      periodeJabatan: '2023–2027',
      pendidikanTerakhir: 'S3',
      jabatanFungsional: 'Lektor',
      tupoksi: 'Memimpin program studi.',
      status: 'returned',
      rowVersion: 1,
      returnNote: 'Periode jabatan belum sesuai.',
    });
  });

  it('returns null for an unknown and for a deleted row', async () => {
    expect(await getPimpinanUnitQuery(randomUUID())).toBeNull();

    const id = await insertPimpinan({ unitKerja: 'Dihapus', deletedAt: new Date() });
    expect(await getPimpinanUnitQuery(id)).toBeNull();
  });

  it('answers for a row of a locked period, since its screens stay readable', async () => {
    const id = await insertPimpinan({ unitKerja: 'Fakultas' });
    await db.update(lkpsPeriodTable).set({ status: 'locked', lockedAt: new Date() }).where(eq(lkpsPeriodTable.id, periodId));

    expect(await getPimpinanUnitQuery(id)).toMatchObject({ id });
  });

  it('allows every signed-in role and turns an unauthenticated reader away', async () => {
    const id = await insertPimpinan({ unitKerja: 'Fakultas' });
    getSessionUser.mockResolvedValue(actor('dosen-pu1a1-g', ['dosen']));

    await expect(getPimpinanUnitQuery(id)).resolves.toBeDefined();

    getSessionUser.mockResolvedValue(null);
    await expect(getPimpinanUnitQuery(id)).rejects.toThrow();
  });
});
