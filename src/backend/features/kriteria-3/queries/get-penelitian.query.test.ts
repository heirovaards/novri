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

const { getPenelitianQuery } = await import('./get-penelitian.query');

const db = getTestDb();
let prodiId: string;
let tsYearId: string;
let ketuaId: string;
let anggotaId: string;
let penelitianId: string;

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

  await createTestUserRow({ id: 'kaprodi-penelitian-gpq', email: 'kaprodi-penelitian-gpq@test.local', name: 'Kaprodi Penelitian GPQ' });

  const [ketua] = await db.insert(dosenTable).values({ prodiId, nidn: '0401019060', nama: 'Dr. Ketua Get' }).returning({ id: dosenTable.id });
  const [anggota] = await db.insert(dosenTable).values({ prodiId, nidn: '0401019061', nama: 'Dr. Anggota Get' }).returning({ id: dosenTable.id });
  ketuaId = ketua!.id;
  anggotaId = anggota!.id;
});

beforeEach(async () => {
  await clearPeriodScopedRows();
  await db.insert(lkpsPeriodTable).values({ prodiId, tsYearId, status: 'open', createdBy: 'kaprodi-penelitian-gpq' });
  getSessionUser.mockResolvedValue(actor('kaprodi-penelitian-gpq', ['kaprodi']));

  const [mhs] = await db.insert(mahasiswaTable).values({ prodiId, nim: '2021099', nama: 'Mahasiswa Get', angkatanYearId: tsYearId, jalur: 'reguler', status: 'aktif' }).returning({ id: mahasiswaTable.id });

  const [row] = await db.insert(tridharmaTable).values({ prodiId, kind: 'penelitian', judul: 'Riset Detail', ownerDosenId: ketuaId, durasiTahun: 2, sumberLingkup: 'N', status: 'draft' }).returning({ id: tridharmaTable.id });
  penelitianId = row!.id;
  await db.insert(tridharmaDosenTable).values([
    { tridharmaId: penelitianId, dosenId: ketuaId, peran: 'ketua' },
    { tridharmaId: penelitianId, dosenId: anggotaId, peran: 'anggota' },
  ]);
  await db.insert(tridharmaMahasiswaTable).values({ tridharmaId: penelitianId, mahasiswaId: mhs!.id });
  await db.insert(tridharmaDanaTable).values({ tridharmaId: penelitianId, academicYearId: tsYearId, amountRp: 15_000_000 });
});

afterAll(async () => {
  await clearPeriodScopedRows();
  await db.delete(dosenTable);
});

describe('getPenelitianQuery', () => {
  it('returns the row with its Ketua, Anggota, Mahasiswa and Pendanaan', async () => {
    const detail = await getPenelitianQuery(penelitianId);

    expect(detail).toMatchObject({
      judul: 'Riset Detail',
      ketua: { id: ketuaId, nama: 'Dr. Ketua Get' },
      anggota: [{ id: anggotaId, nama: 'Dr. Anggota Get' }],
      sumberLingkup: 'N',
      durasiTahun: 2,
      pendanaan: { [tsYearId]: 15_000_000 },
    });
    expect(detail?.mahasiswa).toHaveLength(1);
  });

  it('returns null for an unknown id and for the other kind', async () => {
    expect(await getPenelitianQuery('11111111-1111-4111-8111-111111111111')).toBeNull();

    const [pkm] = await db.insert(tridharmaTable).values({ prodiId, kind: 'pkm', judul: 'PkM Lain', ownerDosenId: ketuaId, status: 'draft' }).returning({ id: tridharmaTable.id });
    expect(await getPenelitianQuery(pkm!.id)).toBeNull();
  });

  it("lets a DTPR read a row that is not theirs (D-21 removed per-owner filtering)", async () => {
    getSessionUser.mockResolvedValue(actor('dtpr-other', ['dtpr'], anggotaId));
    expect(await getPenelitianQuery(penelitianId)).not.toBeNull();
  });

  it('lets the Ketua DTPR read their own row', async () => {
    getSessionUser.mockResolvedValue(actor('dtpr-ketua', ['dtpr'], ketuaId));
    const detail = await getPenelitianQuery(penelitianId);
    expect(detail).not.toBeNull();
  });
});
