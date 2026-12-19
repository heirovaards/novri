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
import { prodiTable } from '../../../db/tables/prodi.table';
import { publikasiTable } from '../../../db/tables/publikasi.table';

const { getSessionUser } = vi.hoisted(() => ({ getSessionUser: vi.fn() }));
vi.mock('../../../auth/get-session-user', () => ({ getSessionUser }));

const { listPublikasiQuery } = await import('./list-publikasi.query');

const db = getTestDb();
let prodiId: string;
let tsYearId: string;
let ts1YearId: string;
let dosenAId: string;
let dosenBId: string;

function actor(id: string, roles: SessionUser['roles'], dosenId: string | null = null): SessionUser {
  return { id, name: `User ${id}`, email: `${id}@test.local`, roles, prodiId, dosenId, mustChangePassword: false };
}

async function clearPeriodScopedRows(): Promise<void> {
  await db.delete(evidenceLinkTable);
  await db.delete(fileTable);
  await db.delete(publikasiTable);
  await clearEntryTables();
}

async function insertPublikasi(judul: string, dosenId: string, academicYearId: string): Promise<string> {
  const [row] = await db.insert(publikasiTable).values({ prodiId, dosenId, judul, academicYearId, ownerDosenId: dosenId, status: 'draft' }).returning({ id: publikasiTable.id });
  return row!.id;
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

  await createTestUserRow({ id: 'kaprodi-publikasi-lpq', email: 'kaprodi-publikasi-lpq@test.local', name: 'Kaprodi Publikasi LPQ' });

  const [a] = await db.insert(dosenTable).values({ prodiId, nidn: '0401019080', nama: 'Dr. Awal Publikasi' }).returning({ id: dosenTable.id });
  const [b] = await db.insert(dosenTable).values({ prodiId, nidn: '0401019081', nama: 'Dr. Zulu Publikasi' }).returning({ id: dosenTable.id });
  dosenAId = a!.id;
  dosenBId = b!.id;
});

beforeEach(async () => {
  await clearPeriodScopedRows();
  await db.insert(lkpsPeriodTable).values({ prodiId, tsYearId, status: 'open', createdBy: 'kaprodi-publikasi-lpq' });

  getSessionUser.mockResolvedValue(actor('kaprodi-publikasi-lpq', ['kaprodi']));
});

afterAll(async () => {
  await clearPeriodScopedRows();
  await db.delete(dosenTable);
});

describe('listPublikasiQuery', () => {
  it('returns an empty list with no rows', async () => {
    expect(await listPublikasiQuery()).toEqual([]);
  });

  it('orders by Nama DTPR A–Z, then Tahun, then Judul', async () => {
    await insertPublikasi('Judul Z', dosenBId, ts1YearId);
    await insertPublikasi('Judul B', dosenAId, tsYearId);
    await insertPublikasi('Judul A', dosenAId, ts1YearId);

    const rows = await listPublikasiQuery();
    expect(rows.map((row) => [row.dosenNama, row.judul])).toEqual([
      ['Dr. Awal Publikasi', 'Judul A'],
      ['Dr. Awal Publikasi', 'Judul B'],
      ['Dr. Zulu Publikasi', 'Judul Z'],
    ]);
  });

  it('counts evidence files', async () => {
    const id = await insertPublikasi('Judul Lengkap', dosenAId, ts1YearId);

    const [file] = await db
      .insert(fileTable)
      .values({ prodiId, storageKey: 'test/bukti.pdf', originalName: 'bukti.pdf', mime: 'application/pdf', sizeBytes: 10, sha256: 'x', uploadedBy: 'kaprodi-publikasi-lpq' })
      .returning({ id: fileTable.id });
    await db.insert(evidenceLinkTable).values({ fileId: file!.id, entityType: 'publikasi', entityId: id, slot: 'bukti', createdBy: 'kaprodi-publikasi-lpq' });

    const [row] = await listPublikasiQuery();
    expect(row).toMatchObject({ buktiCount: 1 });
  });

  it('leaves out a deleted row', async () => {
    await db.insert(publikasiTable).values({ prodiId, dosenId: dosenAId, judul: 'Dihapus', academicYearId: ts1YearId, ownerDosenId: dosenAId, status: 'draft', deletedAt: new Date() });
    expect(await listPublikasiQuery()).toEqual([]);
  });

  it('shows every Dosen’s rows to a DTPR as well (D-21 removed per-owner filtering)', async () => {
    await insertPublikasi('Milik A', dosenAId, ts1YearId);
    await insertPublikasi('Milik B', dosenBId, ts1YearId);

    getSessionUser.mockResolvedValue(actor('dtpr-a', ['dtpr'], dosenAId));
    const rows = await listPublikasiQuery();
    expect(rows).toHaveLength(2);
    expect(rows.map((row) => row.judul)).toEqual(expect.arrayContaining(['Milik A', 'Milik B']));
  });
});
