import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type { SessionUser } from '@shared/types/session-user.type';
import { getTestDb } from '../../../../../tests/helpers/get-test-db';
import { clearEntryTables } from '../../../../../tests/helpers/clear-entry-tables';
import { createTestUserRow } from '../../../../../tests/helpers/create-test-user-row';
import { seedOrganisation } from '../../../db/seed/seed-organisation';
import { seedAcademicYears } from '../../../db/seed/seed-academic-years';
import { academicYearTable } from '../../../db/tables/academic-year.table';
import { evidenceLinkTable } from '../../../db/tables/evidence-link.table';
import { fileTable } from '../../../db/tables/file.table';
import { lkpsPeriodTable } from '../../../db/tables/lkps-period.table';
import { mhsDataTable } from '../../../db/tables/mhs-data.table';
import { mhsKondisiTable } from '../../../db/tables/mhs-kondisi.table';
import { prodiTable } from '../../../db/tables/prodi.table';

const { getSessionUser } = vi.hoisted(() => ({ getSessionUser: vi.fn() }));
vi.mock('../../../auth/get-session-user', () => ({ getSessionUser }));

const { listKondisiMahasiswaQuery } = await import('./list-kondisi-mahasiswa.query');

const db = getTestDb();
let prodiId: string;
let tsYearId: string;
let ts1YearId: string;
let ts2YearId: string;
let periodId: string;

function actor(id: string, roles: SessionUser['roles']): SessionUser {
  return { id, name: `User ${id}`, email: `${id}@test.local`, roles, prodiId, dosenId: null, mustChangePassword: false };
}

async function uploadFile(name: string): Promise<string> {
  const [file] = await db
    .insert(fileTable)
    .values({ prodiId, storageKey: `test/${name}`, originalName: name, mime: 'application/pdf', sizeBytes: 100, sha256: `${name}-${Math.random()}`, uploadedBy: 'kaprodi-kondisi-lq' })
    .returning({ id: fileTable.id });
  return file!.id;
}

async function clearPeriodScopedRows(): Promise<void> {
  await db.delete(evidenceLinkTable);
  await db.delete(fileTable);
  await clearEntryTables();
}

beforeAll(async () => {
  await seedOrganisation(db);
  await seedAcademicYears(db);
  const [prodi] = await db.select({ id: prodiTable.id }).from(prodiTable).limit(1);
  prodiId = prodi!.id;
  const [tsYear] = await db.select({ id: academicYearTable.id }).from(academicYearTable).where(eq(academicYearTable.startYear, 2025)).limit(1);
  tsYearId = tsYear!.id;
  const [ts1Year] = await db.select({ id: academicYearTable.id }).from(academicYearTable).where(eq(academicYearTable.startYear, 2024)).limit(1);
  ts1YearId = ts1Year!.id;
  const [ts2Year] = await db.select({ id: academicYearTable.id }).from(academicYearTable).where(eq(academicYearTable.startYear, 2023)).limit(1);
  ts2YearId = ts2Year!.id;
  await createTestUserRow({ id: 'kaprodi-kondisi-lq', email: 'kaprodi-kondisi-lq@test.local', name: 'Kaprodi Kondisi LQ' });
  await createTestUserRow({ id: 'dtpr-kondisi-lq', email: 'dtpr-kondisi-lq@test.local', name: 'DTPR Kondisi LQ' });
});

beforeEach(async () => {
  await clearPeriodScopedRows();
  const [period] = await db.insert(lkpsPeriodTable).values({ prodiId, tsYearId, status: 'open', createdBy: 'kaprodi-kondisi-lq' }).returning({ id: lkpsPeriodTable.id });
  periodId = period!.id;

  getSessionUser.mockResolvedValue(actor('kaprodi-kondisi-lq', ['kaprodi']));
});

afterAll(clearPeriodScopedRows);

describe('listKondisiMahasiswaQuery', () => {
  it('answers no period with an empty result', async () => {
    await clearEntryTables();
    expect(await listKondisiMahasiswaQuery()).toEqual([]);
  });

  it('returns exactly three cards, TS-2 first, each with no row and no verified Mahasiswa Baru', async () => {
    const cards = await listKondisiMahasiswaQuery();
    expect(cards).toHaveLength(3);
    expect(cards.map((card) => card.year.label)).toEqual(['TS-2', 'TS-1', 'TS']);
    for (const card of cards) {
      expect(card.row).toBeNull();
      expect(card.verifiedBaru).toBeNull();
    }
  });

  it('fills a cohort’s card from its live row, with the bukti evidence slot', async () => {
    const [row] = await db
      .insert(mhsKondisiTable)
      .values({ prodiId, periodId, cohortYearId: tsYearId, aktifTs: 40, lulusTs: 5, doTs: 2, status: 'submitted', createdBy: 'kaprodi-kondisi-lq', updatedBy: 'kaprodi-kondisi-lq' })
      .returning({ id: mhsKondisiTable.id });
    const fileId = await uploadFile('kondisi-bukti.pdf');
    await db.insert(evidenceLinkTable).values({ fileId, entityType: 'mhs_kondisi', entityId: row!.id, slot: 'bukti', createdBy: 'kaprodi-kondisi-lq' });

    const cards = await listKondisiMahasiswaQuery();
    const tsCard = cards.find((card) => card.year.label === 'TS');
    expect(tsCard?.row).toMatchObject({ id: row!.id, aktifTs: 40, lulusTs: 5, doTs: 2, status: 'submitted' });
    expect(tsCard?.row?.bukti).toEqual([expect.objectContaining({ id: fileId, name: 'kondisi-bukti.pdf' })]);
  });

  it('reads verifiedBaru from 2.A.1’s verified row only, per cohort year', async () => {
    await db.insert(mhsDataTable).values({
      prodiId,
      academicYearId: ts1YearId,
      status: 'verified',
      baruRegDiterima: 30,
      baruRegAfirmasi: 2,
      baruRegKk: 1,
      baruRplDiterima: 0,
      baruRplAfirmasi: 0,
      baruRplKk: 0,
      createdBy: 'kaprodi-kondisi-lq',
      updatedBy: 'kaprodi-kondisi-lq',
    });
    await db.insert(mhsDataTable).values({
      prodiId,
      academicYearId: ts2YearId,
      status: 'submitted',
      baruRegDiterima: 99,
      createdBy: 'kaprodi-kondisi-lq',
      updatedBy: 'kaprodi-kondisi-lq',
    });

    const cards = await listKondisiMahasiswaQuery();
    expect(cards.find((card) => card.year.label === 'TS-1')?.verifiedBaru).toBe(33);
    expect(cards.find((card) => card.year.label === 'TS-2')?.verifiedBaru).toBeNull();
    expect(cards.find((card) => card.year.label === 'TS')?.verifiedBaru).toBeNull();
  });

  it('allows every signed-in role and turns an unauthenticated reader away', async () => {
    getSessionUser.mockResolvedValue(actor('dtpr-kondisi-lq', ['dtpr']));
    await expect(listKondisiMahasiswaQuery()).resolves.toBeDefined();

    getSessionUser.mockResolvedValue(null);
    await expect(listKondisiMahasiswaQuery()).rejects.toThrow();
  });
});
