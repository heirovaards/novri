import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type { SessionUser } from '@shared/types/session-user.type';
import { getTestDb } from '../../../../../tests/helpers/get-test-db';
import { clearEntryTables } from '../../../../../tests/helpers/clear-entry-tables';
import { createTestUserRow } from '../../../../../tests/helpers/create-test-user-row';
import { seedOrganisation } from '../../../db/seed/seed-organisation';
import { dosenTable } from '../../../db/tables/dosen.table';
import { prodiTable } from '../../../db/tables/prodi.table';
import { tridharmaDosenTable } from '../../../db/tables/tridharma-dosen.table';
import { tridharmaTable } from '../../../db/tables/tridharma.table';

const { getSessionUser } = vi.hoisted(() => ({ getSessionUser: vi.fn() }));
vi.mock('../../../auth/get-session-user', () => ({ getSessionUser }));

const { searchPkmOptionsQuery } = await import('./search-pkm-options.query');

const db = getTestDb();
let prodiId: string;
let dosenAId: string;
let dosenBId: string;

function actor(id: string, roles: SessionUser['roles'], dosenId: string | null = null): SessionUser {
  return { id, name: `User ${id}`, email: `${id}@test.local`, roles, prodiId, dosenId, mustChangePassword: false };
}

/** Every pickable PkM has exactly one Ketua row (`saveTridharmaChildren`'s own guarantee), the join `searchPkmOptionsQuery` now reads `ketuaNama` through. */
async function insertPkm(values: { ownerDosenId: string; kind: 'pkm' | 'penelitian'; judul: string }): Promise<string> {
  const [row] = await db.insert(tridharmaTable).values({ prodiId, ...values }).returning({ id: tridharmaTable.id });
  await db.insert(tridharmaDosenTable).values({ tridharmaId: row!.id, dosenId: values.ownerDosenId, peran: 'ketua' });
  return row!.id;
}

async function clearRows(): Promise<void> {
  await db.delete(tridharmaDosenTable);
  await db.delete(tridharmaTable);
  await clearEntryTables();
}

beforeAll(async () => {
  await seedOrganisation(db);
  const [prodi] = await db.select({ id: prodiTable.id }).from(prodiTable).limit(1);
  prodiId = prodi!.id;
  await createTestUserRow({ id: 'kaprodi-pkm-opt', email: 'kaprodi-pkm-opt@test.local', name: 'Kaprodi PkM Opt' });
  await createTestUserRow({ id: 'dtpr-pkm-opt', email: 'dtpr-pkm-opt@test.local', name: 'DTPR PkM Opt' });

  await clearRows();
  const [a] = await db.insert(dosenTable).values({ prodiId, nidn: '0401019140', nama: 'Dr. PkM Opt A' }).returning({ id: dosenTable.id });
  const [b] = await db.insert(dosenTable).values({ prodiId, nidn: '0401019141', nama: 'Dr. PkM Opt B' }).returning({ id: dosenTable.id });
  dosenAId = a!.id;
  dosenBId = b!.id;
});

beforeEach(async () => {
  await clearRows();
});

afterAll(async () => {
  await clearRows();
  await db.delete(dosenTable).where(eq(dosenTable.prodiId, prodiId));
});

describe('searchPkmOptionsQuery', () => {
  it('returns every live PkM for a caller with entries.manage_all, with the Ketua name joined in', async () => {
    await insertPkm({ ownerDosenId: dosenAId, kind: 'pkm', judul: 'PkM Milik A' });
    await insertPkm({ ownerDosenId: dosenBId, kind: 'pkm', judul: 'PkM Milik B' });

    getSessionUser.mockResolvedValue(actor('kaprodi-pkm-opt', ['kaprodi']));
    const options = await searchPkmOptionsQuery('PkM');
    expect(options.map((option) => [option.label, option.ketuaNama]).sort()).toEqual([
      ['PkM Milik A', 'Dr. PkM Opt A'],
      ['PkM Milik B', 'Dr. PkM Opt B'],
    ]);
  });

  it('returns every PkM to a DTPR as well (D-21 removed per-owner filtering)', async () => {
    await insertPkm({ ownerDosenId: dosenAId, kind: 'pkm', judul: 'PkM Milik A' });
    await insertPkm({ ownerDosenId: dosenBId, kind: 'pkm', judul: 'PkM Milik B' });

    getSessionUser.mockResolvedValue(actor('dtpr-pkm-opt', ['dtpr'], dosenAId));
    const options = await searchPkmOptionsQuery('PkM');
    expect(options).toEqual([
      { id: expect.any(String), label: 'PkM Milik A', ketuaNama: 'Dr. PkM Opt A' },
      { id: expect.any(String), label: 'PkM Milik B', ketuaNama: 'Dr. PkM Opt B' },
    ]);
  });

  it('never returns a kind: penelitian row', async () => {
    await insertPkm({ ownerDosenId: dosenAId, kind: 'penelitian', judul: 'Penelitian Bukan PkM' });

    getSessionUser.mockResolvedValue(actor('kaprodi-pkm-opt', ['kaprodi']));
    expect(await searchPkmOptionsQuery('Penelitian')).toEqual([]);
  });

  it('never returns a PkM with no Ketua row (dangling, impossible through the UI but not FK-guaranteed)', async () => {
    const [row] = await db.insert(tridharmaTable).values({ prodiId, ownerDosenId: null, kind: 'pkm', judul: 'PkM Tanpa Ketua' }).returning({ id: tridharmaTable.id });

    getSessionUser.mockResolvedValue(actor('kaprodi-pkm-opt', ['kaprodi']));
    expect(await searchPkmOptionsQuery('PkM')).toEqual([]);
    await db.delete(tridharmaTable).where(eq(tridharmaTable.id, row!.id));
  });
});
