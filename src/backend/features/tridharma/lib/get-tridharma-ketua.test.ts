import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { getTestDb } from '../../../../../tests/helpers/get-test-db';
import { clearEntryTables } from '../../../../../tests/helpers/clear-entry-tables';
import { dosenTable } from '../../../db/tables/dosen.table';
import { prodiTable } from '../../../db/tables/prodi.table';
import { seedOrganisation } from '../../../db/seed/seed-organisation';
import { tridharmaDosenTable } from '../../../db/tables/tridharma-dosen.table';
import { tridharmaTable } from '../../../db/tables/tridharma.table';
import { getTridharmaKetua } from './get-tridharma-ketua';

const db = getTestDb();
let prodiId: string;
let ketuaId: string;
let anggotaId: string;

beforeAll(async () => {
  await seedOrganisation(db);
  const [prodi] = await db.select({ id: prodiTable.id }).from(prodiTable).limit(1);
  prodiId = prodi!.id;

  await clearEntryTables();
  const [ketua] = await db.insert(dosenTable).values({ prodiId, nidn: '0401019150', nama: 'Dr. Ketua PkM' }).returning({ id: dosenTable.id });
  const [anggota] = await db.insert(dosenTable).values({ prodiId, nidn: '0401019151', nama: 'Dr. Anggota PkM' }).returning({ id: dosenTable.id });
  ketuaId = ketua!.id;
  anggotaId = anggota!.id;
});

beforeEach(async () => {
  await db.delete(tridharmaDosenTable);
  await db.delete(tridharmaTable);
});

afterAll(async () => {
  await clearEntryTables();
  await db.delete(dosenTable).where(eq(dosenTable.prodiId, prodiId));
});

describe('getTridharmaKetua', () => {
  it("returns the row flagged peran: 'ketua', ignoring anggota rows", async () => {
    const [row] = await db.insert(tridharmaTable).values({ prodiId, kind: 'pkm', judul: 'PkM A', status: 'draft' }).returning({ id: tridharmaTable.id });
    await db.insert(tridharmaDosenTable).values([
      { tridharmaId: row!.id, dosenId: anggotaId, peran: 'anggota' },
      { tridharmaId: row!.id, dosenId: ketuaId, peran: 'ketua' },
    ]);

    expect(await getTridharmaKetua(db, row!.id)).toBe(ketuaId);
  });

  it('returns null when the tridharma row has no Ketua row at all', async () => {
    const [row] = await db.insert(tridharmaTable).values({ prodiId, kind: 'pkm', judul: 'PkM Tanpa Ketua', status: 'draft' }).returning({ id: tridharmaTable.id });

    expect(await getTridharmaKetua(db, row!.id)).toBeNull();
  });
});
