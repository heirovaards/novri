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
import { dosenTable } from '../../../db/tables/dosen.table';
import { evidenceLinkTable } from '../../../db/tables/evidence-link.table';
import { fileTable } from '../../../db/tables/file.table';
import { lkpsPeriodTable } from '../../../db/tables/lkps-period.table';
import { pengembanganDtprTable } from '../../../db/tables/pengembangan-dtpr.table';
import { prodiTable } from '../../../db/tables/prodi.table';
import { refOptionTable } from '../../../db/tables/ref-option.table';

const { getSessionUser } = vi.hoisted(() => ({ getSessionUser: vi.fn() }));
vi.mock('../../../auth/get-session-user', () => ({ getSessionUser }));

const { getPengembanganDtprQuery } = await import('./get-pengembangan-dtpr.query');

const db = getTestDb();
let prodiId: string;
let ts1Id: string;
let tsId: string;
let tugasBelajarId: string;
let ownDosenId: string;
let otherDosenId: string;

function actor(id: string, roles: SessionUser['roles'], dosenId: string | null = null): SessionUser {
  return { id, name: `User ${id}`, email: `${id}@test.local`, roles, prodiId, dosenId, mustChangePassword: false };
}

async function insertRow(values: Partial<typeof pengembanganDtprTable.$inferInsert> = {}): Promise<string> {
  const merged = { prodiId, dosenId: ownDosenId, academicYearId: ts1Id, jenisId: tugasBelajarId, status: 'draft' as const, ...values };
  const [row] = await db
    .insert(pengembanganDtprTable)
    .values({ ...merged, ownerDosenId: merged.dosenId })
    .returning({ id: pengembanganDtprTable.id });
  return row!.id;
}

async function clearPeriodScopedRows(): Promise<void> {
  await db.delete(evidenceLinkTable);
  await db.delete(fileTable);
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
  ts1Id = byStartYear.get(2023)!;
  tsId = byStartYear.get(2024)!;

  const [jenis] = await db.select({ id: refOptionTable.id }).from(refOptionTable).where(eq(refOptionTable.type, 'jenis_pengembangan_dtpr')).limit(1);
  tugasBelajarId = jenis!.id;

  await createTestUserRow({ id: 'kaprodi-pdtpr-gq', email: 'kaprodi-pdtpr-gq@test.local', name: 'Kaprodi PDTPR GQ' });
  await createTestUserRow({ id: 'dtpr-other-pdtpr-gq', email: 'dtpr-other-pdtpr-gq@test.local', name: 'DTPR Other PDTPR GQ' });
  await createTestUserRow({ id: 'adminsistem-pdtpr-gq', email: 'adminsistem-pdtpr-gq@test.local', name: 'Admin Sistem PDTPR GQ' });
});

beforeEach(async () => {
  await clearPeriodScopedRows();
  await db.delete(dosenTable);
  const [own] = await db.insert(dosenTable).values({ prodiId, nidn: '0401019080', nama: 'Dr. Own Get' }).returning({ id: dosenTable.id });
  const [other] = await db.insert(dosenTable).values({ prodiId, nidn: '0401019081', nama: 'Dr. Other Get' }).returning({ id: dosenTable.id });
  ownDosenId = own!.id;
  otherDosenId = other!.id;

  await db.insert(lkpsPeriodTable).values({ prodiId, tsYearId: tsId, status: 'open', createdBy: 'kaprodi-pdtpr-gq' });

  getSessionUser.mockResolvedValue(actor('kaprodi-pdtpr-gq', ['kaprodi']));
});

afterAll(async () => {
  await clearPeriodScopedRows();
  await db.delete(dosenTable);
});

describe('getPengembanganDtprQuery', () => {
  it('returns the row the form has to fill, with its evidence files', async () => {
    const id = await insertRow({ keterangan: 'Tugas belajar S3', status: 'returned', returnNote: 'Keterangan belum jelas.' });
    const [file] = await db
      .insert(fileTable)
      .values({ prodiId, storageKey: 'test/sk.pdf', originalName: 'sk.pdf', mime: 'application/pdf', sizeBytes: 100, sha256: 'sk', uploadedBy: 'kaprodi-pdtpr-gq' })
      .returning({ id: fileTable.id });
    await db.insert(evidenceLinkTable).values({ fileId: file!.id, entityType: 'pengembangan_dtpr', entityId: id, slot: 'bukti', createdBy: 'kaprodi-pdtpr-gq' });

    expect(await getPengembanganDtprQuery(id)).toEqual({
      id,
      dosenId: ownDosenId,
      dosenNama: 'Dr. Own Get',
      dosenNidn: '0401019080',
      jenisId: tugasBelajarId,
      academicYearId: ts1Id,
      keterangan: 'Tugas belajar S3',
      status: 'returned',
      rowVersion: 1,
      returnNote: 'Keterangan belum jelas.',
      bukti: [{ id: file!.id, name: 'sk.pdf', size: 100, mime: 'application/pdf' }],
    });
  });

  it('returns null for an unknown and for a deleted row', async () => {
    expect(await getPengembanganDtprQuery(randomUUID())).toBeNull();

    const id = await insertRow({ deletedAt: new Date() });
    expect(await getPengembanganDtprQuery(id)).toBeNull();
  });

  it("lets a DTPR read another Dosen's row (D-21 removed per-owner filtering)", async () => {
    const id = await insertRow({ dosenId: otherDosenId });
    getSessionUser.mockResolvedValue(actor('dtpr-other-pdtpr-gq', ['dtpr'], ownDosenId));

    expect(await getPengembanganDtprQuery(id)).not.toBeNull();
  });

  it('allows every signed-in role and turns an unauthenticated reader away', async () => {
    const id = await insertRow();
    getSessionUser.mockResolvedValue(actor('adminsistem-pdtpr-gq', ['admin_sistem']));

    await expect(getPengembanganDtprQuery(id)).resolves.toBeDefined();

    getSessionUser.mockResolvedValue(null);
    await expect(getPengembanganDtprQuery(id)).rejects.toThrow();
  });
});
