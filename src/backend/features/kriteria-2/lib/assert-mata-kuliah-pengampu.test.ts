import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { SessionUser } from '@shared/types/session-user.type';
import { getTestDb } from '../../../../../tests/helpers/get-test-db';
import { seedOrganisation } from '../../../db/seed/seed-organisation';
import { dosenTable } from '../../../db/tables/dosen.table';
import { mataKuliahTable } from '../../../db/tables/mata-kuliah.table';
import { mkDosenTable } from '../../../db/tables/mk-dosen.table';
import { prodiTable } from '../../../db/tables/prodi.table';
import { assertMataKuliahPengampu } from './assert-mata-kuliah-pengampu';

const db = getTestDb();
let prodiId: string;
let mataKuliahId: string;
let otherMataKuliahId: string;
let dosenId: string;

function actor(roles: SessionUser['roles'], dosenIdOverride: string | null = dosenId): SessionUser {
  return { id: 'dosen-mk-pengampu', name: 'User', email: 'mk-pengampu@test.local', roles, prodiId, dosenId: dosenIdOverride, mustChangePassword: false };
}

beforeAll(async () => {
  await seedOrganisation(db);
  const [prodi] = await db.select({ id: prodiTable.id }).from(prodiTable).limit(1);
  prodiId = prodi!.id;
});

beforeEach(async () => {
  await db.delete(mkDosenTable);
  await db.delete(mataKuliahTable);
  await db.delete(dosenTable);

  const [dosen] = await db.insert(dosenTable).values({ prodiId, nidn: 'nidn-mk-pengampu', nama: 'Dosen Uji' }).returning({ id: dosenTable.id });
  dosenId = dosen!.id;

  const [mk] = await db.insert(mataKuliahTable).values({ prodiId, kode: 'MK01', nama: 'Mata Kuliah Uji', sks: 3, semester: 1 }).returning({ id: mataKuliahTable.id });
  mataKuliahId = mk!.id;
  const [other] = await db.insert(mataKuliahTable).values({ prodiId, kode: 'MK02', nama: 'Mata Kuliah Lain', sks: 3, semester: 1 }).returning({ id: mataKuliahTable.id });
  otherMataKuliahId = other!.id;

  await db.insert(mkDosenTable).values({ mataKuliahId, dosenId });
});

// Without this, the last test's fixtures (mk_dosen, mata_kuliah, dosen) outlive the file and
// break whichever test file runs next — `beforeEach` only cleans up before a test, not after
// the file's last one.
afterAll(async () => {
  await db.delete(mkDosenTable);
  await db.delete(mataKuliahTable);
  await db.delete(dosenTable);
});

describe('assertMataKuliahPengampu', () => {
  it('allows entries.manage_all regardless of pengampu', async () => {
    await db.transaction((tx) => expect(assertMataKuliahPengampu(tx, actor(['admin_prodi']), otherMataKuliahId)).resolves.toBeUndefined());
  });

  it('allows a Dosen pengampu of the course', async () => {
    await db.transaction((tx) => expect(assertMataKuliahPengampu(tx, actor(['dosen']), mataKuliahId)).resolves.toBeUndefined());
  });

  it('refuses a Dosen who does not teach the course', async () => {
    await db.transaction((tx) => expect(assertMataKuliahPengampu(tx, actor(['dosen']), otherMataKuliahId)).rejects.toMatchObject({ code: 'FORBIDDEN' }));
  });

  it('refuses curriculum.edit_own without a linked dosenId', async () => {
    await db.transaction((tx) => expect(assertMataKuliahPengampu(tx, actor(['dosen'], null), mataKuliahId)).rejects.toMatchObject({ code: 'FORBIDDEN' }));
  });

  it('refuses a role with neither capability', async () => {
    await db.transaction((tx) => expect(assertMataKuliahPengampu(tx, actor(['dtpr']), mataKuliahId)).rejects.toMatchObject({ code: 'FORBIDDEN' }));
  });
});
