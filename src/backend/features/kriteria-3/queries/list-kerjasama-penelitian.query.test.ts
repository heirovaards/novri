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
import { kerjasamaDanaTable } from '../../../db/tables/kerjasama-dana.table';
import { kerjasamaTable } from '../../../db/tables/kerjasama.table';
import { lkpsPeriodTable } from '../../../db/tables/lkps-period.table';
import { mitraTable } from '../../../db/tables/mitra.table';
import { prodiTable } from '../../../db/tables/prodi.table';

const { getSessionUser } = vi.hoisted(() => ({ getSessionUser: vi.fn() }));
vi.mock('../../../auth/get-session-user', () => ({ getSessionUser }));

const { listKerjasamaPenelitianQuery } = await import('./list-kerjasama-penelitian.query');

const db = getTestDb();
let prodiId: string;
let tsYearId: string;
let ts1YearId: string;
let mitraId: string;
let dosenAId: string;

function actor(id: string, roles: SessionUser['roles'], dosenId: string | null = null): SessionUser {
  return { id, name: `User ${id}`, email: `${id}@test.local`, roles, prodiId, dosenId, mustChangePassword: false };
}

async function clearPeriodScopedRows(): Promise<void> {
  await db.delete(evidenceLinkTable);
  await db.delete(fileTable);
  await db.delete(kerjasamaDanaTable);
  await db.delete(kerjasamaTable);
  await clearEntryTables();
  await db.delete(dosenTable);
  await db.delete(mitraTable);
}

async function insertKerjasama(judul: string, ownerDosenId: string | null, pendanaan: Record<string, number> = {}): Promise<string> {
  const [row] = await db.insert(kerjasamaTable).values({ prodiId, kind: 'penelitian', judul, mitraId, ownerDosenId, status: 'draft' }).returning({ id: kerjasamaTable.id });
  for (const [academicYearId, amountRp] of Object.entries(pendanaan)) await db.insert(kerjasamaDanaTable).values({ kerjasamaId: row!.id, academicYearId, amountRp });
  return row!.id;
}

beforeAll(async () => {
  await seedOrganisation(db);
  await seedAcademicYears(db);
  const [prodi] = await db.select({ id: prodiTable.id }).from(prodiTable).limit(1);
  prodiId = prodi!.id;
  const [ts] = await db.select({ id: academicYearTable.id }).from(academicYearTable).where(eq(academicYearTable.startYear, 2025)).limit(1);
  const [ts1] = await db.select({ id: academicYearTable.id }).from(academicYearTable).where(eq(academicYearTable.startYear, 2024)).limit(1);
  tsYearId = ts!.id;
  ts1YearId = ts1!.id;

  await createTestUserRow({ id: 'kaprodi-kerjasama-lkq', email: 'kaprodi-kerjasama-lkq@test.local', name: 'Kaprodi Kerjasama LKQ' });
});

beforeEach(async () => {
  await clearPeriodScopedRows();
  await db.insert(lkpsPeriodTable).values({ prodiId, tsYearId, status: 'open', createdBy: 'kaprodi-kerjasama-lkq' });

  const [mitra] = await db.insert(mitraTable).values({ prodiId, nama: 'Universitas Mitra LKQ', negara: 'Indonesia' }).returning({ id: mitraTable.id });
  mitraId = mitra!.id;
  const [a] = await db.insert(dosenTable).values({ prodiId, nidn: '0401019060', nama: 'Dr. LKQ A' }).returning({ id: dosenTable.id });
  dosenAId = a!.id;

  getSessionUser.mockResolvedValue(actor('kaprodi-kerjasama-lkq', ['kaprodi']));
});

afterAll(clearPeriodScopedRows);

describe('listKerjasamaPenelitianQuery', () => {
  it('returns an empty list with no rows', async () => {
    expect(await listKerjasamaPenelitianQuery()).toEqual([]);
  });

  it('orders by Judul A–Z', async () => {
    await insertKerjasama('Judul Z', null);
    await insertKerjasama('Judul A', null);
    await insertKerjasama('Judul B', null);

    const rows = await listKerjasamaPenelitianQuery();
    expect(rows.map((row) => row.judul)).toEqual(['Judul A', 'Judul B', 'Judul Z']);
  });

  it('resolves the Mitra name and sums the funded years', async () => {
    await insertKerjasama('Judul Didanai', null, { [tsYearId]: 10_000_000, [ts1YearId]: 5_000_000 });

    const [row] = await listKerjasamaPenelitianQuery();
    expect(row).toMatchObject({ mitraNama: 'Universitas Mitra LKQ', danaTotal: 15_000_000 });
  });

  it('counts evidence files', async () => {
    const id = await insertKerjasama('Judul Lengkap', null);
    const [file] = await db
      .insert(fileTable)
      .values({ prodiId, storageKey: 'test/bukti.pdf', originalName: 'bukti.pdf', mime: 'application/pdf', sizeBytes: 10, sha256: 'x', uploadedBy: 'kaprodi-kerjasama-lkq' })
      .returning({ id: fileTable.id });
    await db.insert(evidenceLinkTable).values({ fileId: file!.id, entityType: 'kerjasama', entityId: id, slot: 'bukti', createdBy: 'kaprodi-kerjasama-lkq' });

    const [row] = await listKerjasamaPenelitianQuery();
    expect(row).toMatchObject({ evidenceCount: 1 });
  });

  it('leaves out a 4.C.1 PkM row and a deleted row', async () => {
    await db.insert(kerjasamaTable).values({ prodiId, kind: 'pkm', judul: 'Kerjasama PkM Lain', mitraId, status: 'draft' });
    await db.insert(kerjasamaTable).values({ prodiId, kind: 'penelitian', judul: 'Dihapus', mitraId, status: 'draft', deletedAt: new Date() });

    expect(await listKerjasamaPenelitianQuery()).toEqual([]);
  });

  it('shows every Dosen’s rows to a DTPR as well (D-21 removed per-owner filtering)', async () => {
    await insertKerjasama('Milik DTPR', dosenAId);
    await insertKerjasama('Milik Prodi', null);

    getSessionUser.mockResolvedValue(actor('dtpr-kerjasama-lkq', ['dtpr'], dosenAId));
    const rows = await listKerjasamaPenelitianQuery();
    expect(rows).toHaveLength(2);
    expect(rows.map((row) => row.judul)).toEqual(expect.arrayContaining(['Milik DTPR', 'Milik Prodi']));
  });
});
