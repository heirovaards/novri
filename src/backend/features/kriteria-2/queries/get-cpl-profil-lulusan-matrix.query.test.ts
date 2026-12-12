import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type { SessionUser } from '@shared/types/session-user.type';
import { getTestDb } from '../../../../../tests/helpers/get-test-db';
import { clearEntryTables } from '../../../../../tests/helpers/clear-entry-tables';
import { createTestUserRow } from '../../../../../tests/helpers/create-test-user-row';
import { seedOrganisation } from '../../../db/seed/seed-organisation';
import { cplTable } from '../../../db/tables/cpl.table';
import { cplPlTable } from '../../../db/tables/cpl-pl.table';
import { prodiTable } from '../../../db/tables/prodi.table';
import { profilLulusanTable } from '../../../db/tables/profil-lulusan.table';

const { getSessionUser } = vi.hoisted(() => ({ getSessionUser: vi.fn() }));
vi.mock('../../../auth/get-session-user', () => ({ getSessionUser }));

const { getCplProfilLulusanMatrixQuery } = await import('./get-cpl-profil-lulusan-matrix.query');

const db = getTestDb();
let prodiId: string;

function actor(id: string, roles: SessionUser['roles']): SessionUser {
  return { id, name: `User ${id}`, email: `${id}@test.local`, roles, prodiId, dosenId: null, mustChangePassword: false };
}

async function clearScoped(): Promise<void> {
  await db.delete(cplPlTable);
  await db.delete(cplTable);
  await db.delete(profilLulusanTable);
  await clearEntryTables();
}

beforeAll(async () => {
  await seedOrganisation(db);
  const [prodi] = await db.select({ id: prodiTable.id }).from(prodiTable).limit(1);
  prodiId = prodi!.id;
  await createTestUserRow({ id: 'adminprodi-gcplpl', email: 'adminprodi-gcplpl@test.local', name: 'Admin Prodi GCPLPL' });
  await createTestUserRow({ id: 'dosen-gcplpl', email: 'dosen-gcplpl@test.local', name: 'Dosen GCPLPL' });
});

beforeEach(async () => {
  await clearScoped();
  getSessionUser.mockResolvedValue(actor('adminprodi-gcplpl', ['admin_prodi']));
});

afterAll(clearScoped);

describe('getCplProfilLulusanMatrixQuery', () => {
  it('returns active CPL and PL ordered by Kode, with no mapping', async () => {
    await db.insert(cplTable).values([
      { prodiId, kode: 'CPL2', deskripsi: 'Kedua', sort: 1 },
      { prodiId, kode: 'CPL1', deskripsi: 'Pertama', sort: 0 },
    ]);
    await db.insert(profilLulusanTable).values([
      { prodiId, kode: 'PL2', deskripsi: 'PL Kedua', sort: 1 },
      { prodiId, kode: 'PL1', deskripsi: 'PL Pertama', sort: 0 },
    ]);

    const result = await getCplProfilLulusanMatrixQuery();

    expect(result.rows.map((row) => row.kode)).toEqual(['CPL1', 'CPL2']);
    expect(result.columns.map((column) => column.kode)).toEqual(['PL1', 'PL2']);
    expect(result.mapped).toEqual([]);
  });

  it('excludes archived CPL and PL', async () => {
    await db.insert(cplTable).values({ prodiId, kode: 'CPL1', deskripsi: 'Arsip', sort: 0, archivedAt: new Date() });
    await db.insert(profilLulusanTable).values({ prodiId, kode: 'PL1', deskripsi: 'Arsip', sort: 0, archivedAt: new Date() });

    const result = await getCplProfilLulusanMatrixQuery();
    expect(result.rows).toEqual([]);
    expect(result.columns).toEqual([]);
  });

  it('carries every currently-mapped pair', async () => {
    const [cpl] = await db.insert(cplTable).values({ prodiId, kode: 'CPL1', deskripsi: 'Pertama', sort: 0 }).returning({ id: cplTable.id });
    const [pl] = await db.insert(profilLulusanTable).values({ prodiId, kode: 'PL1', deskripsi: 'Pertama', sort: 0 }).returning({ id: profilLulusanTable.id });
    await db.insert(cplPlTable).values({ cplId: cpl!.id, profilLulusanId: pl!.id });

    const result = await getCplProfilLulusanMatrixQuery();
    expect(result.mapped).toEqual([{ cplId: cpl!.id, profilLulusanId: pl!.id }]);
  });

  it('allows every signed-in role and turns an unauthenticated reader away', async () => {
    getSessionUser.mockResolvedValue(actor('dosen-gcplpl', ['dosen']));
    await expect(getCplProfilLulusanMatrixQuery()).resolves.toBeDefined();

    getSessionUser.mockResolvedValue(null);
    await expect(getCplProfilLulusanMatrixQuery()).rejects.toThrow();
  });
});
