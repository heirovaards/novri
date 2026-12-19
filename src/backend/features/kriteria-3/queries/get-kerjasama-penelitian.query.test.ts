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
import { kerjasamaDanaTable } from '../../../db/tables/kerjasama-dana.table';
import { kerjasamaTable } from '../../../db/tables/kerjasama.table';
import { lkpsPeriodTable } from '../../../db/tables/lkps-period.table';
import { mitraTable } from '../../../db/tables/mitra.table';
import { prodiTable } from '../../../db/tables/prodi.table';

const { getSessionUser } = vi.hoisted(() => ({ getSessionUser: vi.fn() }));
vi.mock('../../../auth/get-session-user', () => ({ getSessionUser }));

const { getKerjasamaPenelitianQuery } = await import('./get-kerjasama-penelitian.query');

const db = getTestDb();
let prodiId: string;
let tsYearId: string;
let mitraId: string;
let dosenId: string;
let kerjasamaId: string;

function actor(id: string, roles: SessionUser['roles'], dosenIdForActor: string | null = null): SessionUser {
  return { id, name: `User ${id}`, email: `${id}@test.local`, roles, prodiId, dosenId: dosenIdForActor, mustChangePassword: false };
}

async function clearPeriodScopedRows(): Promise<void> {
  await db.delete(kerjasamaDanaTable);
  await db.delete(kerjasamaTable);
  await clearEntryTables();
  await db.delete(dosenTable);
  await db.delete(mitraTable);
}

beforeAll(async () => {
  await seedOrganisation(db);
  await seedAcademicYears(db);
  const [prodi] = await db.select({ id: prodiTable.id }).from(prodiTable).limit(1);
  prodiId = prodi!.id;
  const [ts] = await db.select({ id: academicYearTable.id }).from(academicYearTable).where(eq(academicYearTable.startYear, 2025)).limit(1);
  tsYearId = ts!.id;

  await createTestUserRow({ id: 'kaprodi-kerjasama-gkq', email: 'kaprodi-kerjasama-gkq@test.local', name: 'Kaprodi Kerjasama GKQ' });
});

beforeEach(async () => {
  await clearPeriodScopedRows();
  await db.insert(lkpsPeriodTable).values({ prodiId, tsYearId, status: 'open', createdBy: 'kaprodi-kerjasama-gkq' });
  getSessionUser.mockResolvedValue(actor('kaprodi-kerjasama-gkq', ['kaprodi']));

  const [mitra] = await db.insert(mitraTable).values({ prodiId, nama: 'Universitas Mitra GKQ', negara: 'Indonesia' }).returning({ id: mitraTable.id });
  mitraId = mitra!.id;
  const [dosen] = await db.insert(dosenTable).values({ prodiId, nidn: '0401019070', nama: 'Dr. Kerjasama Get' }).returning({ id: dosenTable.id });
  dosenId = dosen!.id;

  const [row] = await db
    .insert(kerjasamaTable)
    .values({ prodiId, kind: 'penelitian', judul: 'Kerjasama Detail', mitraId, ownerDosenId: dosenId, durasiTahun: 2, sumberLingkup: 'N', status: 'draft' })
    .returning({ id: kerjasamaTable.id });
  kerjasamaId = row!.id;
  await db.insert(kerjasamaDanaTable).values({ kerjasamaId, academicYearId: tsYearId, amountRp: 15_000_000 });
});

afterAll(clearPeriodScopedRows);

describe('getKerjasamaPenelitianQuery', () => {
  it('returns the row with its Mitra, Penanggung Jawab and Pendanaan', async () => {
    const detail = await getKerjasamaPenelitianQuery(kerjasamaId);

    expect(detail).toMatchObject({
      judul: 'Kerjasama Detail',
      mitraId,
      mitraNama: 'Universitas Mitra GKQ',
      dosenId,
      dosenNama: 'Dr. Kerjasama Get',
      sumberLingkup: 'N',
      durasiTahun: 2,
      pendanaan: { [tsYearId]: 15_000_000 },
    });
  });

  it('returns a Prodi-owned row with null dosen fields', async () => {
    const [row] = await db.insert(kerjasamaTable).values({ prodiId, kind: 'penelitian', judul: 'Kerjasama Prodi', mitraId, status: 'draft' }).returning({ id: kerjasamaTable.id });

    const detail = await getKerjasamaPenelitianQuery(row!.id);
    expect(detail).toMatchObject({ dosenId: null, dosenNama: null });
  });

  it('returns null for an unknown id and for the other kind', async () => {
    expect(await getKerjasamaPenelitianQuery('11111111-1111-4111-8111-111111111111')).toBeNull();

    const [pkm] = await db.insert(kerjasamaTable).values({ prodiId, kind: 'pkm', judul: 'Kerjasama PkM Lain', mitraId, status: 'draft' }).returning({ id: kerjasamaTable.id });
    expect(await getKerjasamaPenelitianQuery(pkm!.id)).toBeNull();
  });

  it("lets a DTPR read a row that is not theirs, Prodi-owned included (D-21 removed per-owner filtering)", async () => {
    getSessionUser.mockResolvedValue(actor('dtpr-other-gkq', ['dtpr'], 'ffffffff-ffff-4fff-8fff-ffffffffffff'));
    expect(await getKerjasamaPenelitianQuery(kerjasamaId)).not.toBeNull();

    const [prodiOwned] = await db.insert(kerjasamaTable).values({ prodiId, kind: 'penelitian', judul: 'Kerjasama Prodi', mitraId, status: 'draft' }).returning({ id: kerjasamaTable.id });
    expect(await getKerjasamaPenelitianQuery(prodiOwned!.id)).not.toBeNull();
  });

  it('lets the owning DTPR read their own row', async () => {
    getSessionUser.mockResolvedValue(actor('dtpr-own-gkq', ['dtpr'], dosenId));
    expect(await getKerjasamaPenelitianQuery(kerjasamaId)).not.toBeNull();
  });
});
