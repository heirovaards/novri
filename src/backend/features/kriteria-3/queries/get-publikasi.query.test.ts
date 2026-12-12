import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type { SessionUser } from '@shared/types/session-user.type';
import { getTestDb } from '../../../../../tests/helpers/get-test-db';
import { clearEntryTables } from '../../../../../tests/helpers/clear-entry-tables';
import { createTestUserRow } from '../../../../../tests/helpers/create-test-user-row';
import { seedAcademicYears } from '../../../db/seed/seed-academic-years';
import { seedOrganisation } from '../../../db/seed/seed-organisation';
import { academicYearTable } from '../../../db/tables/academic-year.table';
import { dosenTable } from '../../../db/tables/dosen.table';
import { lkpsPeriodTable } from '../../../db/tables/lkps-period.table';
import { prodiTable } from '../../../db/tables/prodi.table';
import { publikasiTable } from '../../../db/tables/publikasi.table';
import { tridharmaTable } from '../../../db/tables/tridharma.table';

const { getSessionUser } = vi.hoisted(() => ({ getSessionUser: vi.fn() }));
vi.mock('../../../auth/get-session-user', () => ({ getSessionUser }));

const { getPublikasiQuery } = await import('./get-publikasi.query');

const db = getTestDb();
let prodiId: string;
let tsYearId: string;
let ts1YearId: string;
let ownDosenId: string;
let otherDosenId: string;
let publikasiId: string;
let tridharmaId: string;

function actor(id: string, roles: SessionUser['roles'], dosenId: string | null = null): SessionUser {
  return { id, name: `User ${id}`, email: `${id}@test.local`, roles, prodiId, dosenId, mustChangePassword: false };
}

async function clearPeriodScopedRows(): Promise<void> {
  await db.delete(publikasiTable);
  await db.delete(tridharmaTable);
  await clearEntryTables();
}

beforeAll(async () => {
  await seedOrganisation(db);
  await seedAcademicYears(db);
  const [prodi] = await db.select({ id: prodiTable.id }).from(prodiTable).limit(1);
  prodiId = prodi!.id;
  const [ts] = await db.select({ id: academicYearTable.id }).from(academicYearTable).where(eq(academicYearTable.startYear, 2025)).limit(1);
  tsYearId = ts!.id;
  const [ts1] = await db.select({ id: academicYearTable.id }).from(academicYearTable).where(eq(academicYearTable.startYear, 2024)).limit(1);
  ts1YearId = ts1!.id;

  await createTestUserRow({ id: 'kaprodi-publikasi-gpq', email: 'kaprodi-publikasi-gpq@test.local', name: 'Kaprodi Publikasi GPQ' });

  const [own] = await db.insert(dosenTable).values({ prodiId, nidn: '0401019090', nama: 'Dr. Own Get Publikasi' }).returning({ id: dosenTable.id });
  const [other] = await db.insert(dosenTable).values({ prodiId, nidn: '0401019091', nama: 'Dr. Other Get Publikasi' }).returning({ id: dosenTable.id });
  ownDosenId = own!.id;
  otherDosenId = other!.id;
});

beforeEach(async () => {
  await clearPeriodScopedRows();
  await db.insert(lkpsPeriodTable).values({ prodiId, tsYearId, status: 'open', createdBy: 'kaprodi-publikasi-gpq' });
  getSessionUser.mockResolvedValue(actor('kaprodi-publikasi-gpq', ['kaprodi']));

  const [tridharma] = await db.insert(tridharmaTable).values({ prodiId, kind: 'penelitian', judul: 'Riset Terkait', ownerDosenId: ownDosenId, status: 'draft' }).returning({ id: tridharmaTable.id });
  tridharmaId = tridharma!.id;

  const [row] = await db
    .insert(publikasiTable)
    .values({ prodiId, dosenId: ownDosenId, judul: 'Publikasi Detail', jenis: 'S2', academicYearId: ts1YearId, tridharmaId, ownerDosenId: ownDosenId, status: 'draft' })
    .returning({ id: publikasiTable.id });
  publikasiId = row!.id;
});

afterAll(async () => {
  await clearPeriodScopedRows();
  await db.delete(dosenTable);
});

describe('getPublikasiQuery', () => {
  it('returns the row with its Nama DTPR and Penelitian terkait', async () => {
    const detail = await getPublikasiQuery(publikasiId);

    expect(detail).toMatchObject({
      judul: 'Publikasi Detail',
      jenis: 'S2',
      academicYearId: ts1YearId,
      dosenNama: 'Dr. Own Get Publikasi',
      tridharmaId,
      tridharmaJudul: 'Riset Terkait',
    });
  });

  it('returns null for an unknown id', async () => {
    expect(await getPublikasiQuery('11111111-1111-4111-8111-111111111111')).toBeNull();
  });

  it("lets a DTPR read a row that is not theirs (D-21 removed per-owner filtering)", async () => {
    getSessionUser.mockResolvedValue(actor('dtpr-other-publikasi', ['dtpr'], otherDosenId));
    expect(await getPublikasiQuery(publikasiId)).not.toBeNull();
  });

  it('lets the owning DTPR read their own row', async () => {
    getSessionUser.mockResolvedValue(actor('dtpr-own-publikasi', ['dtpr'], ownDosenId));
    expect(await getPublikasiQuery(publikasiId)).not.toBeNull();
  });
});
