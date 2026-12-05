import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type { SessionUser } from '@shared/types/session-user.type';
import { getTestDb } from '../../../../../tests/helpers/get-test-db';
import { clearEntryTables } from '../../../../../tests/helpers/clear-entry-tables';
import { createTestUserRow } from '../../../../../tests/helpers/create-test-user-row';
import { seedAcademicYears } from '../../../db/seed/seed-academic-years';
import { seedOrganisation } from '../../../db/seed/seed-organisation';
import { academicYearTable } from '../../../db/tables/academic-year.table';
import { diseminasiTable } from '../../../db/tables/diseminasi.table';
import { dosenTable } from '../../../db/tables/dosen.table';
import { hkiTable } from '../../../db/tables/hki.table';
import { prodiTable } from '../../../db/tables/prodi.table';
import { publikasiTable } from '../../../db/tables/publikasi.table';
import { tridharmaTable } from '../../../db/tables/tridharma.table';

const { getSessionUser } = vi.hoisted(() => ({ getSessionUser: vi.fn() }));
vi.mock('../../../auth/get-session-user', () => ({ getSessionUser }));

const { listLinkedOutputsQuery } = await import('./list-linked-outputs.query');

const db = getTestDb();
const USER_ID = 'dtpr-linked-q';
let prodiId: string;
let dosenId: string;
let academicYearId: string;

function actor(roles: SessionUser['roles']): SessionUser {
  return { id: USER_ID, name: 'DTPR Linked', email: `${USER_ID}@test.local`, roles, prodiId, dosenId, mustChangePassword: false };
}

beforeAll(async () => {
  await seedOrganisation(db);
  await seedAcademicYears(db);
  const [prodi] = await db.select({ id: prodiTable.id }).from(prodiTable).limit(1);
  prodiId = prodi!.id;
  const [year] = await db.select({ id: academicYearTable.id }).from(academicYearTable).where(eq(academicYearTable.startYear, 2025)).limit(1);
  academicYearId = year!.id;
  await createTestUserRow({ id: USER_ID, email: `${USER_ID}@test.local`, name: 'DTPR Linked' });

  await clearEntryTables();
  const [dosen] = await db.insert(dosenTable).values({ prodiId, nidn: '0401019098', nama: 'Dr. Linked Q' }).returning({ id: dosenTable.id });
  dosenId = dosen!.id;
});

beforeEach(async () => {
  await db.delete(diseminasiTable);
  await db.delete(hkiTable);
  await db.delete(publikasiTable);
  await db.delete(tridharmaTable);
  getSessionUser.mockResolvedValue(actor(['dtpr']));
});

afterAll(async () => {
  await clearEntryTables();
  await db.delete(dosenTable);
});

async function insertTridharma(): Promise<string> {
  const [row] = await db.insert(tridharmaTable).values({ prodiId, kind: 'penelitian', judul: 'Penelitian Induk', ownerDosenId: dosenId, status: 'verified' }).returning({ id: tridharmaTable.id });
  return row!.id;
}

describe('listLinkedOutputsQuery', () => {
  it('returns the live Publikasi and HKI rows linked to a Penelitian', async () => {
    const tridharmaId = await insertTridharma();
    const [publikasi] = await db.insert(publikasiTable).values({ prodiId, dosenId, judul: 'Publikasi X', academicYearId, tridharmaId, status: 'submitted' }).returning({ id: publikasiTable.id });
    const [hki] = await db.insert(hkiTable).values({ prodiId, kind: 'penelitian', judul: 'HKI Y', dosenId, academicYearId, tridharmaId, status: 'verified' }).returning({ id: hkiTable.id });
    await db.insert(publikasiTable).values({ prodiId, dosenId, judul: 'Publikasi Terhapus', academicYearId, tridharmaId, status: 'draft', deletedAt: new Date() });

    const rows = await listLinkedOutputsQuery(tridharmaId);

    expect(rows).toEqual([
      { entityType: 'publikasi', id: publikasi!.id, label: 'Publikasi X', status: 'submitted' },
      { entityType: 'hki', id: hki!.id, label: 'HKI Y', status: 'verified' },
    ]);
  });

  it('returns the live Diseminasi rows linked to a PkM', async () => {
    const [pkm] = await db.insert(tridharmaTable).values({ prodiId, kind: 'pkm', judul: 'PkM Induk', ownerDosenId: dosenId, status: 'verified' }).returning({ id: tridharmaTable.id });
    const [diseminasi] = await db.insert(diseminasiTable).values({ prodiId, academicYearId, tridharmaId: pkm!.id, bentuk: 'Seminar', status: 'verified' }).returning({ id: diseminasiTable.id });

    expect(await listLinkedOutputsQuery(pkm!.id)).toEqual([{ entityType: 'diseminasi', id: diseminasi!.id, label: 'Seminar', status: 'verified' }]);
  });

  it('returns an empty list when nothing links to it', async () => {
    const tridharmaId = await insertTridharma();
    expect(await listLinkedOutputsQuery(tridharmaId)).toEqual([]);
  });
});
