import { randomUUID } from 'node:crypto';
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
import { evidenceLinkTable } from '../../../db/tables/evidence-link.table';
import { fileTable } from '../../../db/tables/file.table';
import { lkpsPeriodTable } from '../../../db/tables/lkps-period.table';
import { prodiTable } from '../../../db/tables/prodi.table';
import { refOptionTable } from '../../../db/tables/ref-option.table';
import { tendikKualifikasiTable } from '../../../db/tables/tendik-kualifikasi.table';

const { getSessionUser } = vi.hoisted(() => ({ getSessionUser: vi.fn() }));
vi.mock('../../../auth/get-session-user', () => ({ getSessionUser }));

const { getKualifikasiTendikQuery } = await import('./get-kualifikasi-tendik.query');

const db = getTestDb();
let prodiId: string;
let tsYearId: string;
let pustakawanId: string;

function actor(id: string, roles: SessionUser['roles']): SessionUser {
  return { id, name: `User ${id}`, email: `${id}@test.local`, roles, prodiId, dosenId: null, mustChangePassword: false };
}

async function insertRow(values: Partial<typeof tendikKualifikasiTable.$inferInsert>): Promise<string> {
  const [row] = await db
    .insert(tendikKualifikasiTable)
    .values({ prodiId, academicYearId: tsYearId, jenisId: pustakawanId, status: 'draft', ...values })
    .returning({ id: tendikKualifikasiTable.id });
  return row!.id;
}

async function clearPeriodScopedRows(): Promise<void> {
  await db.delete(evidenceLinkTable);
  await db.delete(fileTable);
  await db.delete(tendikKualifikasiTable);
  await clearEntryTables();
}

beforeAll(async () => {
  await seedOrganisation(db);
  await seedAcademicYears(db);
  await seedReferenceLists(db);
  const [prodi] = await db.select({ id: prodiTable.id }).from(prodiTable).limit(1);
  prodiId = prodi!.id;
  const years = await db.select({ id: academicYearTable.id }).from(academicYearTable).orderBy(academicYearTable.label).limit(5);
  tsYearId = years[4]!.id;
  const [pustakawan] = await db.select({ id: refOptionTable.id }).from(refOptionTable).where(eq(refOptionTable.type, 'jenis_tendik')).limit(1);
  pustakawanId = pustakawan!.id;
  await createTestUserRow({ id: 'kaprodi-tendik-gq', email: 'kaprodi-tendik-gq@test.local', name: 'Kaprodi Tendik GQ' });
  await createTestUserRow({ id: 'dosen-tendik-gq', email: 'dosen-tendik-gq@test.local', name: 'Dosen Tendik GQ' });
});

beforeEach(async () => {
  await clearPeriodScopedRows();
  await db.insert(lkpsPeriodTable).values({ prodiId, tsYearId, status: 'open', createdBy: 'kaprodi-tendik-gq' });

  getSessionUser.mockResolvedValue(actor('kaprodi-tendik-gq', ['kaprodi']));
});

afterAll(clearPeriodScopedRows);

describe('getKualifikasiTendikQuery', () => {
  it('returns the row the form has to fill, with its evidence files', async () => {
    const id = await insertRow({
      nS3: 0,
      nS2: 1,
      nS1: 2,
      nD4: 0,
      nD3: 0,
      nD2: 0,
      nD1: 0,
      nSma: 1,
      unitKerja: 'Perpustakaan Pusat',
      status: 'returned',
      returnNote: 'Unit Kerja belum sesuai.',
    });
    const [file] = await db
      .insert(fileTable)
      .values({ prodiId, storageKey: 'test/sk.pdf', originalName: 'sk.pdf', mime: 'application/pdf', sizeBytes: 100, sha256: 'sk', uploadedBy: 'kaprodi-tendik-gq' })
      .returning({ id: fileTable.id });
    await db.insert(evidenceLinkTable).values({ fileId: file!.id, entityType: 'tendik_kualifikasi', entityId: id, slot: 'bukti', createdBy: 'kaprodi-tendik-gq' });

    expect(await getKualifikasiTendikQuery(id)).toEqual({
      id,
      jenisId: pustakawanId,
      nS3: 0,
      nS2: 1,
      nS1: 2,
      nD4: 0,
      nD3: 0,
      nD2: 0,
      nD1: 0,
      nSma: 1,
      unitKerja: 'Perpustakaan Pusat',
      status: 'returned',
      rowVersion: 1,
      returnNote: 'Unit Kerja belum sesuai.',
      bukti: [{ id: file!.id, name: 'sk.pdf', size: 100, mime: 'application/pdf' }],
    });
  });

  it('returns null for an unknown and for a deleted row', async () => {
    expect(await getKualifikasiTendikQuery(randomUUID())).toBeNull();

    const id = await insertRow({ deletedAt: new Date() });
    expect(await getKualifikasiTendikQuery(id)).toBeNull();
  });

  it('allows every signed-in role and turns an unauthenticated reader away', async () => {
    const id = await insertRow({});
    getSessionUser.mockResolvedValue(actor('dosen-tendik-gq', ['dosen']));

    await expect(getKualifikasiTendikQuery(id)).resolves.toBeDefined();

    getSessionUser.mockResolvedValue(null);
    await expect(getKualifikasiTendikQuery(id)).rejects.toThrow();
  });
});
