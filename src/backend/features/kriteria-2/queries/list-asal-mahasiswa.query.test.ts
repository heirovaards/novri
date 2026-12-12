import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type { SessionUser } from '@shared/types/session-user.type';
import { getTestDb } from '../../../../../tests/helpers/get-test-db';
import { clearEntryTables } from '../../../../../tests/helpers/clear-entry-tables';
import { createTestUserRow } from '../../../../../tests/helpers/create-test-user-row';
import { seedAcademicYears } from '../../../db/seed/seed-academic-years';
import { seedOrganisation } from '../../../db/seed/seed-organisation';
import { academicYearTable } from '../../../db/tables/academic-year.table';
import { evidenceLinkTable } from '../../../db/tables/evidence-link.table';
import { fileTable } from '../../../db/tables/file.table';
import { lkpsPeriodTable } from '../../../db/tables/lkps-period.table';
import { mhsAsalTable } from '../../../db/tables/mhs-asal.table';
import { mhsAsalTahunTable } from '../../../db/tables/mhs-asal-tahun.table';
import { prodiTable } from '../../../db/tables/prodi.table';

const { getSessionUser } = vi.hoisted(() => ({ getSessionUser: vi.fn() }));
vi.mock('../../../auth/get-session-user', () => ({ getSessionUser }));

const { listAsalMahasiswaQuery } = await import('./list-asal-mahasiswa.query');

const db = getTestDb();
let prodiId: string;
let tsYearId: string;
let ts2YearId: string;

function actor(id: string, roles: SessionUser['roles']): SessionUser {
  return { id, name: `User ${id}`, email: `${id}@test.local`, roles, prodiId, dosenId: null, mustChangePassword: false };
}

async function clearPeriodScopedRows(): Promise<void> {
  await db.delete(evidenceLinkTable);
  await db.delete(fileTable);
  await db.delete(mhsAsalTahunTable);
  await db.delete(mhsAsalTable);
  await clearEntryTables();
}

beforeAll(async () => {
  await seedOrganisation(db);
  await seedAcademicYears(db);
  const [prodi] = await db.select({ id: prodiTable.id }).from(prodiTable).limit(1);
  prodiId = prodi!.id;
  const [ts] = await db.select({ id: academicYearTable.id }).from(academicYearTable).where(eq(academicYearTable.startYear, 2025)).limit(1);
  const [ts2] = await db.select({ id: academicYearTable.id }).from(academicYearTable).where(eq(academicYearTable.startYear, 2023)).limit(1);
  tsYearId = ts!.id;
  ts2YearId = ts2!.id;

  await createTestUserRow({ id: 'kaprodi-asal-lsa', email: 'kaprodi-asal-lsa@test.local', name: 'Kaprodi Asal LSA' });
  await createTestUserRow({ id: 'dosen-asal-lsa', email: 'dosen-asal-lsa@test.local', name: 'Dosen Asal LSA' });
});

beforeEach(async () => {
  await clearPeriodScopedRows();
  await db.insert(lkpsPeriodTable).values({ prodiId, tsYearId, status: 'open', createdBy: 'kaprodi-asal-lsa' });

  getSessionUser.mockResolvedValue(actor('kaprodi-asal-lsa', ['kaprodi']));
});

afterAll(clearPeriodScopedRows);

describe('listAsalMahasiswaQuery', () => {
  it('returns an empty list with no period and with no rows', async () => {
    await clearEntryTables();
    expect(await listAsalMahasiswaQuery()).toEqual([]);
  });

  it('orders by the instrument category order, then by Rincian within a category, and resolves TS-2/TS-1/TS', async () => {
    const [afirmasi] = await db.insert(mhsAsalTable).values({ prodiId, kategori: 'afirmasi', status: 'verified' }).returning({ id: mhsAsalTable.id });
    const [kotaSurabaya] = await db.insert(mhsAsalTable).values({ prodiId, kategori: 'kota_lain', rincian: 'Surabaya', status: 'draft' }).returning({ id: mhsAsalTable.id });
    const [kotaBandung] = await db.insert(mhsAsalTable).values({ prodiId, kategori: 'kota_lain', rincian: 'Bandung', status: 'draft' }).returning({ id: mhsAsalTable.id });
    await db.insert(mhsAsalTahunTable).values({ mhsAsalId: afirmasi!.id, academicYearId: ts2YearId, jumlah: 2 });

    const rows = await listAsalMahasiswaQuery();

    expect(rows.map((row) => [row.kategori, row.rincian])).toEqual([
      ['kota_lain', 'Bandung'],
      ['kota_lain', 'Surabaya'],
      ['afirmasi', null],
    ]);
    expect(rows.find((row) => row.id === afirmasi!.id)).toMatchObject({ kategoriLabel: 'Afirmasi', ts2: 2, ts1: null, ts: null, status: 'verified', evidenceCount: 0 });
    expect(rows.find((row) => row.id === kotaSurabaya!.id)?.kategoriLabel).toBe('Kota/Kabupaten Lain');
    expect(kotaBandung).toBeDefined();
  });

  it('counts linked evidence files', async () => {
    const [row] = await db.insert(mhsAsalTable).values({ prodiId, kategori: 'negara_lain', status: 'draft' }).returning({ id: mhsAsalTable.id });
    const [file] = await db
      .insert(fileTable)
      .values({ prodiId, storageKey: 'test/bukti.pdf', originalName: 'bukti.pdf', mime: 'application/pdf', sizeBytes: 10, sha256: 'x', uploadedBy: 'kaprodi-asal-lsa' })
      .returning({ id: fileTable.id });
    await db.insert(evidenceLinkTable).values({ fileId: file!.id, entityType: 'mhs_asal', entityId: row!.id, slot: 'bukti', createdBy: 'kaprodi-asal-lsa' });

    const rows = await listAsalMahasiswaQuery();
    expect(rows[0]).toMatchObject({ evidenceCount: 1 });
  });

  it('leaves out a deleted row', async () => {
    await db.insert(mhsAsalTable).values({ prodiId, kategori: 'kota_sama', status: 'draft', deletedAt: new Date() });

    expect(await listAsalMahasiswaQuery()).toEqual([]);
  });

  it('allows every signed-in role and turns an unauthenticated reader away', async () => {
    getSessionUser.mockResolvedValue(actor('dosen-asal-lsa', ['dosen']));

    await expect(listAsalMahasiswaQuery()).resolves.toBeDefined();

    getSessionUser.mockResolvedValue(null);
    await expect(listAsalMahasiswaQuery()).rejects.toThrow();
  });
});
