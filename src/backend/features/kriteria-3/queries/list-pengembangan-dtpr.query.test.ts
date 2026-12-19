import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type { SessionUser } from '@shared/types/session-user.type';
import { getTestDb } from '../../../../../tests/helpers/get-test-db';
import { clearEntryTables } from '../../../../../tests/helpers/clear-entry-tables';
import { createTestUserRow } from '../../../../../tests/helpers/create-test-user-row';
import { seedOrganisation } from '../../../db/seed/seed-organisation';
import { seedAcademicYears } from '../../../db/seed/seed-academic-years';
import { seedReferenceLists } from '../../../db/seed/seed-reference-lists';
import { academicYearTable } from '../../../db/tables/academic-year.table';
import { dosenTable } from '../../../db/tables/dosen.table';
import { lkpsPeriodTable } from '../../../db/tables/lkps-period.table';
import { pengembanganDtprTable } from '../../../db/tables/pengembangan-dtpr.table';
import { prodiTable } from '../../../db/tables/prodi.table';
import { refOptionTable } from '../../../db/tables/ref-option.table';

const { getSessionUser } = vi.hoisted(() => ({ getSessionUser: vi.fn() }));
vi.mock('../../../auth/get-session-user', () => ({ getSessionUser }));

const { listPengembanganDtprQuery } = await import('./list-pengembangan-dtpr.query');

const db = getTestDb();
let prodiId: string;
let ts2Id: string;
let ts1Id: string;
let tsId: string;
let outsideRangeYearId: string;
let tugasBelajarId: string;
let sertifikasiId: string;
let dosenAId: string;
let dosenBId: string;

function actor(id: string, roles: SessionUser['roles'], dosenId: string | null = null): SessionUser {
  return { id, name: `User ${id}`, email: `${id}@test.local`, roles, prodiId, dosenId, mustChangePassword: false };
}

async function insertRow(values: Partial<typeof pengembanganDtprTable.$inferInsert>): Promise<string> {
  const merged = { prodiId, dosenId: dosenAId, academicYearId: ts1Id, jenisId: tugasBelajarId, status: 'draft' as const, ...values };
  const [row] = await db
    .insert(pengembanganDtprTable)
    .values({ ...merged, ownerDosenId: merged.dosenId })
    .returning({ id: pengembanganDtprTable.id });
  return row!.id;
}

async function clearPeriodScopedRows(): Promise<void> {
  await db.delete(pengembanganDtprTable);
  await clearEntryTables();
}

beforeAll(async () => {
  await seedOrganisation(db);
  await seedAcademicYears(db);
  await seedReferenceLists(db);
  const [prodi] = await db.select({ id: prodiTable.id }).from(prodiTable).limit(1);
  prodiId = prodi!.id;

  const years = await db.select({ id: academicYearTable.id, startYear: academicYearTable.startYear }).from(academicYearTable);
  const byStartYear = new Map(years.map((year) => [year.startYear, year.id]));
  ts2Id = byStartYear.get(2022)!;
  ts1Id = byStartYear.get(2023)!;
  tsId = byStartYear.get(2024)!;
  outsideRangeYearId = byStartYear.get(2018)!;

  const options = await db.select({ id: refOptionTable.id, label: refOptionTable.label }).from(refOptionTable).where(eq(refOptionTable.type, 'jenis_pengembangan_dtpr'));
  tugasBelajarId = options.find((option) => option.label === 'Tugas Belajar')!.id;
  sertifikasiId = options.find((option) => option.label === 'Sertifikasi Kompetensi')!.id;

  await createTestUserRow({ id: 'kaprodi-pdtpr-lq', email: 'kaprodi-pdtpr-lq@test.local', name: 'Kaprodi PDTPR LQ' });
  await createTestUserRow({ id: 'dtpr-a-pdtpr-lq', email: 'dtpr-a-pdtpr-lq@test.local', name: 'DTPR A PDTPR LQ' });
  await createTestUserRow({ id: 'adminsistem-pdtpr-lq', email: 'adminsistem-pdtpr-lq@test.local', name: 'Admin Sistem PDTPR LQ' });
});

beforeEach(async () => {
  await clearPeriodScopedRows();
  await db.delete(dosenTable);
  const [a] = await db.insert(dosenTable).values({ prodiId, nidn: '0401019070', nama: 'Dr. Awal' }).returning({ id: dosenTable.id });
  const [b] = await db.insert(dosenTable).values({ prodiId, nidn: '0401019071', nama: 'Dr. Besar' }).returning({ id: dosenTable.id });
  dosenAId = a!.id;
  dosenBId = b!.id;

  await db.insert(lkpsPeriodTable).values({ prodiId, tsYearId: tsId, status: 'open', createdBy: 'kaprodi-pdtpr-lq' });

  getSessionUser.mockResolvedValue(actor('kaprodi-pdtpr-lq', ['kaprodi']));
});

afterAll(async () => {
  await clearPeriodScopedRows();
  await db.delete(dosenTable);
});

describe('listPengembanganDtprQuery', () => {
  it('returns an empty list with no period and with no rows', async () => {
    expect(await listPengembanganDtprQuery()).toEqual([]);

    await clearEntryTables();
    expect(await listPengembanganDtprQuery()).toEqual([]);
  });

  it('returns rows across TS-2..TS, ordered by Nama DTPR then Tahun Akademik, with the Jenis label joined in', async () => {
    await insertRow({ dosenId: dosenBId, academicYearId: ts2Id, jenisId: sertifikasiId });
    await insertRow({ dosenId: dosenAId, academicYearId: tsId, jenisId: tugasBelajarId });
    await insertRow({ dosenId: dosenAId, academicYearId: ts2Id, jenisId: tugasBelajarId });

    const rows = await listPengembanganDtprQuery();

    expect(rows.map((row) => [row.dosenNama, row.year.label])).toEqual([
      ['Dr. Awal', 'TS-2'],
      ['Dr. Awal', 'TS'],
      ['Dr. Besar', 'TS-2'],
    ]);
    expect(rows[2]).toMatchObject({ jenisId: sertifikasiId, jenisLabel: 'Sertifikasi Kompetensi', status: 'draft', rowVersion: 1, buktiCount: 0 });
  });

  it('shows a row with no Jenis yet (draft) with a null label', async () => {
    await insertRow({ jenisId: null });

    const rows = await listPengembanganDtprQuery();
    expect(rows[0]).toMatchObject({ jenisId: null, jenisLabel: null });
  });

  it('leaves out deleted rows and rows of another prodi’s year range', async () => {
    await insertRow({ deletedAt: new Date() });
    await insertRow({ academicYearId: outsideRangeYearId });

    expect(await listPengembanganDtprQuery()).toEqual([]);
  });

  it('shows every Dosen’s rows to a DTPR as well (D-21 removed per-owner filtering)', async () => {
    await insertRow({ dosenId: dosenAId });
    await insertRow({ dosenId: dosenBId });

    expect(await listPengembanganDtprQuery()).toHaveLength(2);

    getSessionUser.mockResolvedValue(actor('dtpr-a-pdtpr-lq', ['dtpr'], dosenAId));
    const dtprRows = await listPengembanganDtprQuery();
    expect(dtprRows).toHaveLength(2);
  });

  it('allows every signed-in role and turns an unauthenticated reader away', async () => {
    getSessionUser.mockResolvedValue(actor('adminsistem-pdtpr-lq', ['admin_sistem']));

    await expect(listPengembanganDtprQuery()).resolves.toBeDefined();

    getSessionUser.mockResolvedValue(null);
    await expect(listPengembanganDtprQuery()).rejects.toThrow();
  });
});
