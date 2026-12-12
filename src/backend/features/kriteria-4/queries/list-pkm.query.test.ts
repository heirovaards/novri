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
import { evidenceLinkTable } from '../../../db/tables/evidence-link.table';
import { fileTable } from '../../../db/tables/file.table';
import { lkpsPeriodTable } from '../../../db/tables/lkps-period.table';
import { mahasiswaTable } from '../../../db/tables/mahasiswa.table';
import { prodiTable } from '../../../db/tables/prodi.table';
import { tridharmaDanaTable } from '../../../db/tables/tridharma-dana.table';
import { tridharmaDosenTable } from '../../../db/tables/tridharma-dosen.table';
import { tridharmaMahasiswaTable } from '../../../db/tables/tridharma-mahasiswa.table';
import { tridharmaTable } from '../../../db/tables/tridharma.table';

const { getSessionUser } = vi.hoisted(() => ({ getSessionUser: vi.fn() }));
vi.mock('../../../auth/get-session-user', () => ({ getSessionUser }));

const { listPkmQuery } = await import('./list-pkm.query');

const db = getTestDb();
let prodiId: string;
let tsYearId: string;
let dosenAId: string;
let dosenBId: string;

function actor(id: string, roles: SessionUser['roles'], dosenId: string | null = null): SessionUser {
  return { id, name: `User ${id}`, email: `${id}@test.local`, roles, prodiId, dosenId, mustChangePassword: false };
}

async function clearPeriodScopedRows(): Promise<void> {
  await db.delete(evidenceLinkTable);
  await db.delete(fileTable);
  await db.delete(tridharmaDanaTable);
  await db.delete(tridharmaMahasiswaTable);
  await db.delete(tridharmaDosenTable);
  await db.delete(tridharmaTable);
  await db.delete(mahasiswaTable);
  await clearEntryTables();
}

async function insertPkm(judul: string, ketuaId: string, amountRp: number | null): Promise<string> {
  const [row] = await db.insert(tridharmaTable).values({ prodiId, kind: 'pkm', judul, ownerDosenId: ketuaId, status: 'draft' }).returning({ id: tridharmaTable.id });
  await db.insert(tridharmaDosenTable).values({ tridharmaId: row!.id, dosenId: ketuaId, peran: 'ketua' });
  if (amountRp !== null) await db.insert(tridharmaDanaTable).values({ tridharmaId: row!.id, academicYearId: tsYearId, amountRp });
  return row!.id;
}

beforeAll(async () => {
  await seedOrganisation(db);
  await seedAcademicYears(db);
  const [prodi] = await db.select({ id: prodiTable.id }).from(prodiTable).limit(1);
  prodiId = prodi!.id;
  const [ts] = await db.select({ id: academicYearTable.id }).from(academicYearTable).where(eq(academicYearTable.startYear, 2025)).limit(1);
  tsYearId = ts!.id;

  await createTestUserRow({ id: 'kaprodi-pkm-lpq', email: 'kaprodi-pkm-lpq@test.local', name: 'Kaprodi PkM LPQ' });

  const [a] = await db.insert(dosenTable).values({ prodiId, nidn: '0402019050', nama: 'Dr. Awal PkM' }).returning({ id: dosenTable.id });
  const [b] = await db.insert(dosenTable).values({ prodiId, nidn: '0402019051', nama: 'Dr. Zulu PkM' }).returning({ id: dosenTable.id });
  dosenAId = a!.id;
  dosenBId = b!.id;
});

beforeEach(async () => {
  await clearPeriodScopedRows();
  await db.insert(lkpsPeriodTable).values({ prodiId, tsYearId, status: 'open', createdBy: 'kaprodi-pkm-lpq' });

  getSessionUser.mockResolvedValue(actor('kaprodi-pkm-lpq', ['kaprodi']));
});

afterAll(async () => {
  await clearPeriodScopedRows();
  await db.delete(dosenTable);
});

describe('listPkmQuery', () => {
  it('returns an empty list with no rows', async () => {
    expect(await listPkmQuery()).toEqual([]);
  });

  it('orders by Ketua nama A–Z then Judul', async () => {
    await insertPkm('Judul Z', dosenBId, 10_000_000);
    await insertPkm('Judul B', dosenAId, null);
    await insertPkm('Judul A', dosenAId, null);

    const rows = await listPkmQuery();
    expect(rows.map((row) => [row.ketuaNama, row.judul])).toEqual([
      ['Dr. Awal PkM', 'Judul A'],
      ['Dr. Awal PkM', 'Judul B'],
      ['Dr. Zulu PkM', 'Judul Z'],
    ]);
  });

  it('resolves the TS amount from tridharma_dana', async () => {
    await insertPkm('Judul Didanai', dosenAId, 25_000_000);

    const [row] = await listPkmQuery();
    expect(row).toMatchObject({ ts: 25_000_000, ts2: null, ts1: null });
  });

  it('counts linked Mahasiswa and evidence files', async () => {
    const id = await insertPkm('Judul Lengkap', dosenAId, null);
    const [mhs] = await db.insert(mahasiswaTable).values({ prodiId, nim: '2021501', nama: 'Mahasiswa PkM Satu', angkatanYearId: tsYearId, jalur: 'reguler', status: 'aktif' }).returning({ id: mahasiswaTable.id });
    await db.insert(tridharmaMahasiswaTable).values({ tridharmaId: id, mahasiswaId: mhs!.id });

    const [file] = await db
      .insert(fileTable)
      .values({ prodiId, storageKey: 'test/bukti-pkm.pdf', originalName: 'bukti-pkm.pdf', mime: 'application/pdf', sizeBytes: 10, sha256: 'x-pkm', uploadedBy: 'kaprodi-pkm-lpq' })
      .returning({ id: fileTable.id });
    await db.insert(evidenceLinkTable).values({ fileId: file!.id, entityType: 'tridharma', entityId: id, slot: 'bukti', createdBy: 'kaprodi-pkm-lpq' });

    const [row] = await listPkmQuery();
    expect(row).toMatchObject({ mahasiswaCount: 1, evidenceCount: 1 });
  });

  it('leaves out a 3.A.2 Penelitian row and a deleted row', async () => {
    await db.insert(tridharmaTable).values({ prodiId, kind: 'penelitian', judul: 'Penelitian Lain', ownerDosenId: dosenAId, status: 'draft' });
    await db.insert(tridharmaTable).values({ prodiId, kind: 'pkm', judul: 'Dihapus', ownerDosenId: dosenAId, status: 'draft', deletedAt: new Date() });

    expect(await listPkmQuery()).toEqual([]);
  });

  it('shows every Dosen’s rows to a DTPR as well (D-21 removed per-owner filtering)', async () => {
    await insertPkm('Milik A', dosenAId, null);
    await insertPkm('Milik B', dosenBId, null);

    getSessionUser.mockResolvedValue(actor('dtpr-pkm-a', ['dtpr'], dosenAId));
    const rows = await listPkmQuery();
    expect(rows).toHaveLength(2);
    expect(rows.map((row) => row.judul)).toEqual(expect.arrayContaining(['Milik A', 'Milik B']));
  });
});
