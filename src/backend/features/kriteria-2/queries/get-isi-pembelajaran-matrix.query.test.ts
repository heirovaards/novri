import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type { SessionUser } from '@shared/types/session-user.type';
import { getTestDb } from '../../../../../tests/helpers/get-test-db';
import { createTestUserRow } from '../../../../../tests/helpers/create-test-user-row';
import { seedOrganisation } from '../../../db/seed/seed-organisation';
import { dosenTable } from '../../../db/tables/dosen.table';
import { mataKuliahTable } from '../../../db/tables/mata-kuliah.table';
import { mkDosenTable } from '../../../db/tables/mk-dosen.table';
import { mkPlTable } from '../../../db/tables/mk-pl.table';
import { profilLulusanTable } from '../../../db/tables/profil-lulusan.table';
import { prodiTable } from '../../../db/tables/prodi.table';

const { getSessionUser } = vi.hoisted(() => ({ getSessionUser: vi.fn() }));
vi.mock('../../../auth/get-session-user', () => ({ getSessionUser }));

const { getIsiPembelajaranMatrixQuery } = await import('./get-isi-pembelajaran-matrix.query');

const db = getTestDb();
let prodiId: string;
let mataKuliahOwnId: string;
let mataKuliahOtherId: string;
let profilLulusanId: string;
let dosenId: string;

function actor(roles: SessionUser['roles'], dosenIdOverride: string | null = null): SessionUser {
  return { id: 'gipm-user', name: 'User', email: 'gipm@test.local', roles, prodiId, dosenId: dosenIdOverride, mustChangePassword: false };
}

async function clearScoped(): Promise<void> {
  await db.delete(mkPlTable);
  await db.delete(mkDosenTable);
  await db.delete(mataKuliahTable);
  await db.delete(profilLulusanTable);
  await db.delete(dosenTable);
}

beforeAll(async () => {
  await seedOrganisation(db);
  const [prodi] = await db.select({ id: prodiTable.id }).from(prodiTable).limit(1);
  prodiId = prodi!.id;
  await createTestUserRow({ id: 'gipm-user', email: 'gipm@test.local', name: 'User' });
});

beforeEach(async () => {
  await clearScoped();

  const [ownMk] = await db.insert(mataKuliahTable).values({ prodiId, kode: 'MK02', nama: 'Mata Kuliah Dua', sks: 2, semester: 2 }).returning({ id: mataKuliahTable.id });
  mataKuliahOwnId = ownMk!.id;
  const [otherMk] = await db.insert(mataKuliahTable).values({ prodiId, kode: 'MK01', nama: 'Mata Kuliah Satu', sks: 3, semester: 1 }).returning({ id: mataKuliahTable.id });
  mataKuliahOtherId = otherMk!.id;
  await db.insert(mataKuliahTable).values({ prodiId, kode: 'MK99', nama: 'Mata Kuliah Arsip', sks: 3, semester: 1, archivedAt: new Date() });

  const [pl] = await db.insert(profilLulusanTable).values({ prodiId, kode: 'PL1', deskripsi: 'Profil Uji', sort: 1 }).returning({ id: profilLulusanTable.id });
  profilLulusanId = pl!.id;
  await db.insert(profilLulusanTable).values({ prodiId, kode: 'PL9', deskripsi: 'Arsip', sort: 2, archivedAt: new Date() });

  const [dosen] = await db.insert(dosenTable).values({ prodiId, nidn: 'nidn-gipm', nama: 'Dosen Uji' }).returning({ id: dosenTable.id });
  dosenId = dosen!.id;
  await db.insert(mkDosenTable).values({ mataKuliahId: mataKuliahOwnId, dosenId });

  await db.insert(mkPlTable).values({ mataKuliahId: mataKuliahOwnId, profilLulusanId });

  getSessionUser.mockResolvedValue(actor(['admin_prodi']));
});

afterAll(clearScoped);

describe('getIsiPembelajaranMatrixQuery', () => {
  it('orders active rows by semester then kode, excluding archived rows and columns', async () => {
    const data = await getIsiPembelajaranMatrixQuery();

    expect(data.rows.map((row) => row.kode)).toEqual(['MK01', 'MK02']);
    expect(data.columns.map((column) => column.kode)).toEqual(['PL1']);
  });

  it('reports the current mapping', async () => {
    const data = await getIsiPembelajaranMatrixQuery();

    expect(data.mapped).toEqual([`${mataKuliahOwnId}::${profilLulusanId}`]);
  });

  it('enables every row for entries.manage_all', async () => {
    const data = await getIsiPembelajaranMatrixQuery();

    expect(data.rows.every((row) => !row.disabled)).toBe(true);
  });

  it('leaves every row editable for a Dosen (D-21 removed per-owner filtering)', async () => {
    getSessionUser.mockResolvedValue(actor(['dosen'], dosenId));

    const data = await getIsiPembelajaranMatrixQuery();

    expect(data.rows.find((row) => row.id === mataKuliahOwnId)?.disabled).toBe(false);
    expect(data.rows.find((row) => row.id === mataKuliahOtherId)?.disabled).toBe(false);
  });
});
