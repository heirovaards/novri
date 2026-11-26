import { randomUUID } from 'node:crypto';
import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import type { SessionUser } from '@shared/types/session-user.type';
import { getTestDb } from '../../../../../tests/helpers/get-test-db';
import { createTestUserRow } from '../../../../../tests/helpers/create-test-user-row';
import { seedOrganisation } from '../../../db/seed/seed-organisation';
import { prodiTable } from '../../../db/tables/prodi.table';
import { dosenTable } from '../../../db/tables/dosen.table';

const { getSessionUser } = vi.hoisted(() => ({ getSessionUser: vi.fn() }));
vi.mock('../../../auth/get-session-user', () => ({ getSessionUser }));

const { getDosenPrefillAction } = await import('./get-dosen-prefill.action');

const db = getTestDb();
let prodiId: string;
let otherProdiId: string;
let dosenId: string;

function actor(id: string, roles: SessionUser['roles']): SessionUser {
  return { id, name: `User ${id}`, email: `${id}@test.local`, roles, prodiId, dosenId: null, mustChangePassword: false };
}

beforeAll(async () => {
  await seedOrganisation(db);
  const [prodi] = await db.select().from(prodiTable).limit(1);
  prodiId = prodi!.id;
  const [other] = await db.insert(prodiTable).values({ fakultasId: prodi!.fakultasId, nama: 'Prodi Lain PU1A1', kode: 'PU1A1PF', jenjang: prodi!.jenjang }).returning({ id: prodiTable.id });
  otherProdiId = other!.id;

  await createTestUserRow({ id: 'kaprodi-pu1a1-pf', email: 'kaprodi-pu1a1-pf@test.local', name: 'Kaprodi PU1A1 PF' });
  await createTestUserRow({ id: 'dtpr-pu1a1-pf', email: 'dtpr-pu1a1-pf@test.local', name: 'DTPR PU1A1 PF' });

  const [dosen] = await db
    .insert(dosenTable)
    .values({ prodiId, nidn: '9990001002', nama: '[Nama Dosen 1]', pendidikanTerakhir: 'S3', jabatanFungsional: 'Lektor Kepala' })
    .returning({ id: dosenTable.id });
  dosenId = dosen!.id;

  getSessionUser.mockResolvedValue(actor('kaprodi-pu1a1-pf', ['kaprodi']));
});

afterAll(async () => {
  await db.delete(dosenTable).where(eq(dosenTable.id, dosenId));
  await db.delete(prodiTable).where(eq(prodiTable.id, otherProdiId));
});

describe('getDosenPrefillAction', () => {
  it('returns the Dosen’s current Nama, Pendidikan Terakhir and Jabatan Fungsional', async () => {
    const result = await getDosenPrefillAction(dosenId);

    expect(result).toMatchObject({ ok: true, data: { namaKetua: '[Nama Dosen 1]', pendidikanTerakhir: 'S3', jabatanFungsional: 'Lektor Kepala' } });
  });

  it('refuses a Dosen id of another prodi and an unknown id, both as NOT_FOUND', async () => {
    const [otherDosen] = await db.insert(dosenTable).values({ prodiId: otherProdiId, nidn: '9990001003', nama: '[Nama Dosen Lain]' }).returning({ id: dosenTable.id });

    expect(await getDosenPrefillAction(otherDosen!.id)).toMatchObject({ ok: false, code: 'NOT_FOUND' });
    expect(await getDosenPrefillAction(randomUUID())).toMatchObject({ ok: false, code: 'NOT_FOUND' });

    await db.delete(dosenTable).where(eq(dosenTable.id, otherDosen!.id));
  });

  it('refuses a malformed id', async () => {
    expect(await getDosenPrefillAction('not-a-uuid')).toMatchObject({ ok: false, code: 'INVALID_INPUT' });
  });

  it('refuses a DTPR, who holds entries.manage_own but never entries.manage_all', async () => {
    getSessionUser.mockResolvedValue(actor('dtpr-pu1a1-pf', ['dtpr']));

    expect(await getDosenPrefillAction(dosenId)).toMatchObject({ ok: false, code: 'FORBIDDEN' });

    getSessionUser.mockResolvedValue(actor('kaprodi-pu1a1-pf', ['kaprodi']));
  });
});
