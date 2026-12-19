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
import { mahasiswaTable } from '../../../db/tables/mahasiswa.table';
import { prodiTable } from '../../../db/tables/prodi.table';
import { tridharmaDanaTable } from '../../../db/tables/tridharma-dana.table';
import { tridharmaDosenTable } from '../../../db/tables/tridharma-dosen.table';
import { tridharmaMahasiswaTable } from '../../../db/tables/tridharma-mahasiswa.table';
import { tridharmaTable } from '../../../db/tables/tridharma.table';

const { getSessionUser } = vi.hoisted(() => ({ getSessionUser: vi.fn() }));
vi.mock('../../../auth/get-session-user', () => ({ getSessionUser }));

const { getPkmQuery } = await import('./get-pkm.query');

const db = getTestDb();
let prodiId: string;
let tsYearId: string;
let ketuaId: string;
let anggotaId: string;
let pkmId: string;

function actor(id: string, roles: SessionUser['roles'], dosenId: string | null = null): SessionUser {
  return { id, name: `User ${id}`, email: `${id}@test.local`, roles, prodiId, dosenId, mustChangePassword: false };
}

async function clearPeriodScopedRows(): Promise<void> {
  await db.delete(tridharmaDanaTable);
  await db.delete(tridharmaMahasiswaTable);
  await db.delete(tridharmaDosenTable);
  await db.delete(tridharmaTable);
  await db.delete(mahasiswaTable);
  await clearEntryTables();
}

beforeAll(async () => {
  await seedOrganisation(db);
  await seedAcademicYears(db);
  const [prodi] = await db.select({ id: prodiTable.id }).from(prodiTable).limit(1);
  prodiId = prodi!.id;
  const [ts] = await db.select({ id: academicYearTable.id }).from(academicYearTable).where(eq(academicYearTable.startYear, 2025)).limit(1);
  tsYearId = ts!.id;

  await createTestUserRow({ id: 'kaprodi-pkm-gpq', email: 'kaprodi-pkm-gpq@test.local', name: 'Kaprodi PkM GPQ' });

  const [ketua] = await db.insert(dosenTable).values({ prodiId, nidn: '0402019060', nama: 'Dr. Ketua PkM Get' }).returning({ id: dosenTable.id });
  const [anggota] = await db.insert(dosenTable).values({ prodiId, nidn: '0402019061', nama: 'Dr. Anggota PkM Get' }).returning({ id: dosenTable.id });
  ketuaId = ketua!.id;
  anggotaId = anggota!.id;
});

beforeEach(async () => {
  await clearPeriodScopedRows();
  await db.insert(lkpsPeriodTable).values({ prodiId, tsYearId, status: 'open', createdBy: 'kaprodi-pkm-gpq' });
  getSessionUser.mockResolvedValue(actor('kaprodi-pkm-gpq', ['kaprodi']));

  const [mhs] = await db.insert(mahasiswaTable).values({ prodiId, nim: '2021599', nama: 'Mahasiswa PkM Get', angkatanYearId: tsYearId, jalur: 'reguler', status: 'aktif' }).returning({ id: mahasiswaTable.id });

  const [row] = await db.insert(tridharmaTable).values({ prodiId, kind: 'pkm', judul: 'PkM Detail', ownerDosenId: ketuaId, durasiTahun: 2, sumberLingkup: 'N', status: 'draft' }).returning({ id: tridharmaTable.id });
  pkmId = row!.id;
  await db.insert(tridharmaDosenTable).values([
    { tridharmaId: pkmId, dosenId: ketuaId, peran: 'ketua' },
    { tridharmaId: pkmId, dosenId: anggotaId, peran: 'anggota' },
  ]);
  await db.insert(tridharmaMahasiswaTable).values({ tridharmaId: pkmId, mahasiswaId: mhs!.id });
  await db.insert(tridharmaDanaTable).values({ tridharmaId: pkmId, academicYearId: tsYearId, amountRp: 15_000_000 });
});

afterAll(async () => {
  await clearPeriodScopedRows();
  await db.delete(dosenTable);
});

describe('getPkmQuery', () => {
  it('returns the row with its Ketua, Anggota, Mahasiswa and Pendanaan', async () => {
    const detail = await getPkmQuery(pkmId);

    expect(detail).toMatchObject({
      judul: 'PkM Detail',
      ketua: { id: ketuaId, nama: 'Dr. Ketua PkM Get' },
      anggota: [{ id: anggotaId, nama: 'Dr. Anggota PkM Get' }],
      sumberLingkup: 'N',
      durasiTahun: 2,
      pendanaan: { [tsYearId]: 15_000_000 },
    });
    expect(detail?.mahasiswa).toHaveLength(1);
  });

  it('returns null for an unknown id and for the other kind', async () => {
    expect(await getPkmQuery('11111111-1111-4111-8111-111111111111')).toBeNull();

    const [penelitian] = await db.insert(tridharmaTable).values({ prodiId, kind: 'penelitian', judul: 'Penelitian Lain', ownerDosenId: ketuaId, status: 'draft' }).returning({ id: tridharmaTable.id });
    expect(await getPkmQuery(penelitian!.id)).toBeNull();
  });

  it("lets a DTPR read a row that is not theirs (D-21 removed per-owner filtering)", async () => {
    getSessionUser.mockResolvedValue(actor('dtpr-pkm-other', ['dtpr'], anggotaId));
    expect(await getPkmQuery(pkmId)).not.toBeNull();
  });

  it('lets the Ketua DTPR read their own row', async () => {
    getSessionUser.mockResolvedValue(actor('dtpr-pkm-ketua', ['dtpr'], ketuaId));
    const detail = await getPkmQuery(pkmId);
    expect(detail).not.toBeNull();
  });
});
