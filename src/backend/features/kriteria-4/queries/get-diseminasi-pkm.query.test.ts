import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type { SessionUser } from '@shared/types/session-user.type';
import { getTestDb } from '../../../../../tests/helpers/get-test-db';
import { clearEntryTables } from '../../../../../tests/helpers/clear-entry-tables';
import { createTestUserRow } from '../../../../../tests/helpers/create-test-user-row';
import { seedOrganisation } from '../../../db/seed/seed-organisation';
import { seedAcademicYears } from '../../../db/seed/seed-academic-years';
import { academicYearTable } from '../../../db/tables/academic-year.table';
import { diseminasiTable } from '../../../db/tables/diseminasi.table';
import { dosenTable } from '../../../db/tables/dosen.table';
import { evidenceLinkTable } from '../../../db/tables/evidence-link.table';
import { fileTable } from '../../../db/tables/file.table';
import { lkpsPeriodTable } from '../../../db/tables/lkps-period.table';
import { prodiTable } from '../../../db/tables/prodi.table';
import { tridharmaDosenTable } from '../../../db/tables/tridharma-dosen.table';
import { tridharmaTable } from '../../../db/tables/tridharma.table';

const { getSessionUser } = vi.hoisted(() => ({ getSessionUser: vi.fn() }));
vi.mock('../../../auth/get-session-user', () => ({ getSessionUser }));

const { getDiseminasiPkmQuery } = await import('./get-diseminasi-pkm.query');

const db = getTestDb();
let prodiId: string;
let ts1Id: string;
let tsId: string;
let ownDosenId: string;
let otherDosenId: string;
let ownPkmId: string;
let otherPkmId: string;

function actor(id: string, roles: SessionUser['roles'], dosenId: string | null = null): SessionUser {
  return { id, name: `User ${id}`, email: `${id}@test.local`, roles, prodiId, dosenId, mustChangePassword: false };
}

async function insertRow(values: Partial<typeof diseminasiTable.$inferInsert> = {}): Promise<string> {
  const merged = { prodiId, tridharmaId: ownPkmId, ownerDosenId: ownDosenId, academicYearId: ts1Id, status: 'draft' as const, ...values };
  const [row] = await db.insert(diseminasiTable).values(merged).returning({ id: diseminasiTable.id });
  return row!.id;
}

async function clearPeriodScopedRows(): Promise<void> {
  await db.delete(evidenceLinkTable);
  await db.delete(fileTable);
  await db.delete(diseminasiTable);
  await db.delete(tridharmaDosenTable);
  await db.delete(tridharmaTable);
  await clearEntryTables();
}

beforeAll(async () => {
  await seedOrganisation(db);
  await seedAcademicYears(db);
  const [prodi] = await db.select({ id: prodiTable.id }).from(prodiTable).limit(1);
  prodiId = prodi!.id;

  const years = await db.select({ id: academicYearTable.id, startYear: academicYearTable.startYear }).from(academicYearTable);
  const byStartYear = new Map(years.map((year) => [year.startYear, year.id]));
  ts1Id = byStartYear.get(2023)!;
  tsId = byStartYear.get(2024)!;

  await createTestUserRow({ id: 'kaprodi-dis-gq', email: 'kaprodi-dis-gq@test.local', name: 'Kaprodi Diseminasi GQ' });
  await createTestUserRow({ id: 'dtpr-other-dis-gq', email: 'dtpr-other-dis-gq@test.local', name: 'DTPR Other Diseminasi GQ' });
  await createTestUserRow({ id: 'adminsistem-dis-gq', email: 'adminsistem-dis-gq@test.local', name: 'Admin Sistem Diseminasi GQ' });
});

beforeEach(async () => {
  await clearPeriodScopedRows();
  await db.delete(dosenTable);
  const [own] = await db.insert(dosenTable).values({ prodiId, nidn: '0404019100', nama: 'Dr. Own Diseminasi' }).returning({ id: dosenTable.id });
  const [other] = await db.insert(dosenTable).values({ prodiId, nidn: '0404019101', nama: 'Dr. Other Diseminasi' }).returning({ id: dosenTable.id });
  ownDosenId = own!.id;
  otherDosenId = other!.id;

  const [ownPkm] = await db.insert(tridharmaTable).values({ prodiId, kind: 'pkm', judul: 'PkM Milik Sendiri', ownerDosenId: ownDosenId, status: 'verified' }).returning({ id: tridharmaTable.id });
  ownPkmId = ownPkm!.id;
  await db.insert(tridharmaDosenTable).values({ tridharmaId: ownPkmId, dosenId: ownDosenId, peran: 'ketua' });

  const [otherPkm] = await db.insert(tridharmaTable).values({ prodiId, kind: 'pkm', judul: 'PkM Milik Lain', ownerDosenId: otherDosenId, status: 'verified' }).returning({ id: tridharmaTable.id });
  otherPkmId = otherPkm!.id;
  await db.insert(tridharmaDosenTable).values({ tridharmaId: otherPkmId, dosenId: otherDosenId, peran: 'ketua' });

  await db.insert(lkpsPeriodTable).values({ prodiId, tsYearId: tsId, status: 'open', createdBy: 'kaprodi-dis-gq' });

  getSessionUser.mockResolvedValue(actor('kaprodi-dis-gq', ['kaprodi']));
});

afterAll(async () => {
  await clearPeriodScopedRows();
  await db.delete(dosenTable);
});

describe('getDiseminasiPkmQuery', () => {
  it('returns the row the form has to fill, with the linked PkM’s Judul and Ketua and its evidence files', async () => {
    const id = await insertRow({ lingkup: 'N', bentuk: 'Seminar nasional', status: 'returned', returnNote: 'Belum lengkap.' });
    const [file] = await db
      .insert(fileTable)
      .values({ prodiId, storageKey: 'test/dis.pdf', originalName: 'dis.pdf', mime: 'application/pdf', sizeBytes: 100, sha256: 'dis', uploadedBy: 'kaprodi-dis-gq' })
      .returning({ id: fileTable.id });
    await db.insert(evidenceLinkTable).values({ fileId: file!.id, entityType: 'diseminasi', entityId: id, slot: 'bukti', createdBy: 'kaprodi-dis-gq' });

    expect(await getDiseminasiPkmQuery(id)).toEqual({
      id,
      tridharmaId: ownPkmId,
      pkmJudul: 'PkM Milik Sendiri',
      dosenNama: 'Dr. Own Diseminasi',
      lingkup: 'N',
      academicYearId: ts1Id,
      bentuk: 'Seminar nasional',
      status: 'returned',
      rowVersion: 1,
      returnNote: 'Belum lengkap.',
      bukti: [{ id: file!.id, name: 'dis.pdf', size: 100, mime: 'application/pdf' }],
    });
  });

  it('returns null for an unknown and for a deleted row', async () => {
    expect(await getDiseminasiPkmQuery(randomUUID())).toBeNull();

    const id = await insertRow({ deletedAt: new Date() });
    expect(await getDiseminasiPkmQuery(id)).toBeNull();
  });

  it("lets a DTPR read the Diseminasi of a PkM they do not lead (D-21 removed per-owner filtering)", async () => {
    const id = await insertRow({ tridharmaId: otherPkmId, ownerDosenId: otherDosenId });
    getSessionUser.mockResolvedValue(actor('dtpr-other-dis-gq', ['dtpr'], ownDosenId));

    expect(await getDiseminasiPkmQuery(id)).not.toBeNull();
  });

  it('allows every signed-in role and turns an unauthenticated reader away', async () => {
    const id = await insertRow();
    getSessionUser.mockResolvedValue(actor('adminsistem-dis-gq', ['admin_sistem']));

    await expect(getDiseminasiPkmQuery(id)).resolves.toBeDefined();

    getSessionUser.mockResolvedValue(null);
    await expect(getDiseminasiPkmQuery(id)).rejects.toThrow();
  });
});
