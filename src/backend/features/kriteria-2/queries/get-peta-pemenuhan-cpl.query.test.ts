import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type { SessionUser } from '@shared/types/session-user.type';
import { getTestDb } from '../../../../../tests/helpers/get-test-db';
import { clearEntryTables } from '../../../../../tests/helpers/clear-entry-tables';
import { createTestUserRow } from '../../../../../tests/helpers/create-test-user-row';
import { seedOrganisation } from '../../../db/seed/seed-organisation';
import { cplTable } from '../../../db/tables/cpl.table';
import { cpmkTable } from '../../../db/tables/cpmk.table';
import { cpmkMkTable } from '../../../db/tables/cpmk-mk.table';
import { dosenTable } from '../../../db/tables/dosen.table';
import { mataKuliahTable } from '../../../db/tables/mata-kuliah.table';
import { mkDosenTable } from '../../../db/tables/mk-dosen.table';
import { prodiTable } from '../../../db/tables/prodi.table';

const { getSessionUser } = vi.hoisted(() => ({ getSessionUser: vi.fn() }));
vi.mock('../../../auth/get-session-user', () => ({ getSessionUser }));

const { getPetaPemenuhanCplQuery } = await import('./get-peta-pemenuhan-cpl.query');

const db = getTestDb();
let prodiId: string;

function actor(roles: SessionUser['roles'], dosenId: string | null = null): SessionUser {
  return { id: 'gppc-user', name: 'User', email: 'gppc@test.local', roles, prodiId, dosenId, mustChangePassword: false };
}

async function clearScoped(): Promise<void> {
  await db.delete(cpmkMkTable);
  await db.delete(mkDosenTable);
  await db.delete(cpmkTable);
  await db.delete(mataKuliahTable);
  await db.delete(dosenTable);
  await db.delete(cplTable);
  await clearEntryTables();
}

beforeAll(async () => {
  await seedOrganisation(db);
  const [prodi] = await db.select({ id: prodiTable.id }).from(prodiTable).limit(1);
  prodiId = prodi!.id;
  await createTestUserRow({ id: 'gppc-user', email: 'gppc@test.local', name: 'User GPPC' });
});

beforeEach(async () => {
  await clearScoped();
  getSessionUser.mockResolvedValue(actor(['admin_prodi']));
});

afterAll(clearScoped);

describe('getPetaPemenuhanCplQuery', () => {
  it('returns an empty structure when there is no master data yet', async () => {
    const result = await getPetaPemenuhanCplQuery();
    expect(result).toEqual({ cpl: [], mataKuliahOptions: [], canManageAll: true });
  });

  it('nests active CPMK under active CPL, ordered by sort, with their mapped active Mata Kuliah', async () => {
    const [cplA] = await db.insert(cplTable).values({ prodiId, kode: 'CPL-2', deskripsi: 'CPL Dua', sort: 1 }).returning({ id: cplTable.id });
    const [cplB] = await db.insert(cplTable).values({ prodiId, kode: 'CPL-1', deskripsi: 'CPL Satu', sort: 0 }).returning({ id: cplTable.id });
    const [cpmk] = await db.insert(cpmkTable).values({ cplId: cplB!.id, kode: 'CPMK-1', deskripsi: 'CPMK Satu', sort: 0 }).returning({ id: cpmkTable.id });
    const [mk] = await db.insert(mataKuliahTable).values({ prodiId, kode: 'MK01', nama: 'Mata Kuliah Satu', sks: 3, semester: 1 }).returning({ id: mataKuliahTable.id });
    await db.insert(cpmkMkTable).values({ cpmkId: cpmk!.id, mataKuliahId: mk!.id });

    const result = await getPetaPemenuhanCplQuery();

    expect(result.cpl.map((row) => row.id)).toEqual([cplB!.id, cplA!.id]);
    expect(result.cpl[0]!.cpmk).toEqual([{ id: cpmk!.id, kode: 'CPMK-1', deskripsi: 'CPMK Satu', mataKuliah: [{ id: mk!.id, kode: 'MK01', semester: 1 }] }]);
    expect(result.cpl[1]!.cpmk).toEqual([]);
  });

  it('excludes archived CPL, CPMK and Mata Kuliah entirely', async () => {
    const [cpl] = await db.insert(cplTable).values({ prodiId, kode: 'CPL-1', deskripsi: 'CPL', sort: 0, archivedAt: new Date() }).returning({ id: cplTable.id });
    await db.insert(cpmkTable).values({ cplId: cpl!.id, kode: 'CPMK-1', deskripsi: 'CPMK', sort: 0 });
    await db.insert(mataKuliahTable).values({ prodiId, kode: 'MK01', nama: 'MK', sks: 3, semester: 1, archivedAt: new Date() });

    const result = await getPetaPemenuhanCplQuery();

    expect(result.cpl).toEqual([]);
    expect(result.mataKuliahOptions).toEqual([]);
  });

  it('flags every option editable for entries.manage_all', async () => {
    await db.insert(mataKuliahTable).values({ prodiId, kode: 'MK01', nama: 'MK', sks: 3, semester: 1 });

    const result = await getPetaPemenuhanCplQuery();

    expect(result.mataKuliahOptions).toMatchObject([{ kode: 'MK01', canEdit: true }]);
    expect(result.canManageAll).toBe(true);
  });

  it('flags only the caller\'s own courses editable for curriculum.edit_own alone', async () => {
    const [dosen] = await db.insert(dosenTable).values({ prodiId, nidn: 'nidn-gppc', nama: 'Dosen GPPC' }).returning({ id: dosenTable.id });
    const [mkOwn] = await db.insert(mataKuliahTable).values({ prodiId, kode: 'MK01', nama: 'MK Sendiri', sks: 3, semester: 1 }).returning({ id: mataKuliahTable.id });
    const [mkOther] = await db.insert(mataKuliahTable).values({ prodiId, kode: 'MK02', nama: 'MK Lain', sks: 3, semester: 2 }).returning({ id: mataKuliahTable.id });
    await db.insert(mkDosenTable).values({ mataKuliahId: mkOwn!.id, dosenId: dosen!.id });
    getSessionUser.mockResolvedValue(actor(['dosen'], dosen!.id));

    const result = await getPetaPemenuhanCplQuery();

    expect(result.canManageAll).toBe(false);
    expect(result.mataKuliahOptions).toEqual(
      expect.arrayContaining([
        { id: mkOwn!.id, kode: 'MK01', nama: 'MK Sendiri', semester: 1, canEdit: true },
        { id: mkOther!.id, kode: 'MK02', nama: 'MK Lain', semester: 2, canEdit: false },
      ]),
    );
  });

  it('is reachable by curriculum.edit_own alone, with no entries.manage_all', async () => {
    getSessionUser.mockResolvedValue(actor(['dosen'], '00000000-0000-0000-0000-000000000001'));
    await expect(getPetaPemenuhanCplQuery()).resolves.toMatchObject({ canManageAll: false });
  });
});
