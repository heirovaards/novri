import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type { SessionUser } from '@shared/types/session-user.type';
import { getTestDb } from '../../../../../tests/helpers/get-test-db';
import { clearEntryTables } from '../../../../../tests/helpers/clear-entry-tables';
import { createTestUserRow } from '../../../../../tests/helpers/create-test-user-row';
import { seedAcademicYears } from '../../../db/seed/seed-academic-years';
import { seedOrganisation } from '../../../db/seed/seed-organisation';
import { seedReferenceLists } from '../../../db/seed/seed-reference-lists';
import { academicYearTable } from '../../../db/tables/academic-year.table';
import { evidenceLinkTable } from '../../../db/tables/evidence-link.table';
import { fakultasTable } from '../../../db/tables/fakultas.table';
import { fileTable } from '../../../db/tables/file.table';
import { lkpsPeriodTable } from '../../../db/tables/lkps-period.table';
import { prodiTable } from '../../../db/tables/prodi.table';
import { refOptionTable } from '../../../db/tables/ref-option.table';
import { tataKelolaTable } from '../../../db/tables/tata-kelola.table';

const { getSessionUser } = vi.hoisted(() => ({ getSessionUser: vi.fn() }));
vi.mock('../../../auth/get-session-user', () => ({ getSessionUser }));

const { getTataKelolaQuery } = await import('./get-tata-kelola.query');

const db = getTestDb();
let prodiId: string;
let tsYearId: string;
let periodId: string;
let otherProdiId: string;
let jenisId: string;

function actor(id: string, roles: SessionUser['roles']): SessionUser {
  return { id, name: `User ${id}`, email: `${id}@test.local`, roles, prodiId, dosenId: null, mustChangePassword: false };
}

async function clearPeriodScopedRows(): Promise<void> {
  await db.delete(evidenceLinkTable);
  await db.delete(fileTable);
  await db.delete(tataKelolaTable);
  await clearEntryTables();
}

beforeAll(async () => {
  await seedOrganisation(db);
  await seedAcademicYears(db);
  await seedReferenceLists(db);
  const [prodi] = await db.select({ id: prodiTable.id }).from(prodiTable).limit(1);
  prodiId = prodi!.id;
  const [ts] = await db.select({ id: academicYearTable.id }).from(academicYearTable).where(eq(academicYearTable.startYear, 2025)).limit(1);
  tsYearId = ts!.id;

  const [jenis] = await db.select({ id: refOptionTable.id }).from(refOptionTable).where(eq(refOptionTable.type, 'jenis_tata_kelola')).limit(1);
  jenisId = jenis!.id;

  await createTestUserRow({ id: 'kaprodi-tk-gq', email: 'kaprodi-tk-gq@test.local', name: 'Kaprodi TK GQ' });

  const [fakultas] = await db.select({ id: fakultasTable.id }).from(fakultasTable).limit(1);
  const [otherProdi] = await db.insert(prodiTable).values({ nama: 'Prodi Lain TK GQ', kode: 'LAIN-TK-GQ', fakultasId: fakultas!.id, jenjang: 'S1' }).returning({ id: prodiTable.id });
  otherProdiId = otherProdi!.id;
});

beforeEach(async () => {
  await clearPeriodScopedRows();
  const [period] = await db.insert(lkpsPeriodTable).values({ prodiId, tsYearId, status: 'open', createdBy: 'kaprodi-tk-gq' }).returning({ id: lkpsPeriodTable.id });
  periodId = period!.id;

  getSessionUser.mockResolvedValue(actor('kaprodi-tk-gq', ['kaprodi']));
});

afterAll(async () => {
  await clearPeriodScopedRows();
  await db.delete(prodiTable).where(eq(prodiTable.id, otherProdiId));
});

describe('getTataKelolaQuery', () => {
  it('returns the row with its evidence files', async () => {
    const [row] = await db
      .insert(tataKelolaTable)
      .values({ prodiId, periodId, jenisId, namaSistem: 'SIAKAD', akses: 'internet', unitPengelola: 'UPT TIK', status: 'draft' })
      .returning({ id: tataKelolaTable.id });
    const [file] = await db
      .insert(fileTable)
      .values({ prodiId, storageKey: 'test/bukti.pdf', originalName: 'bukti.pdf', mime: 'application/pdf', sizeBytes: 10, sha256: 'y', uploadedBy: 'kaprodi-tk-gq' })
      .returning({ id: fileTable.id });
    await db.insert(evidenceLinkTable).values({ fileId: file!.id, entityType: 'tata_kelola', entityId: row!.id, slot: 'bukti', createdBy: 'kaprodi-tk-gq' });

    const detail = await getTataKelolaQuery(row!.id);

    expect(detail).toMatchObject({ id: row!.id, jenisId, jenisCustom: null, namaSistem: 'SIAKAD', akses: 'internet', unitPengelola: 'UPT TIK', status: 'draft', rowVersion: 1 });
    expect(detail?.buktiFiles).toEqual([{ id: file!.id, name: 'bukti.pdf', size: 10, mime: 'application/pdf' }]);
  });

  it('returns null for an unknown id, a deleted row and another prodi’s row', async () => {
    expect(await getTataKelolaQuery('11111111-1111-4111-8111-111111111111')).toBeNull();

    const [deleted] = await db.insert(tataKelolaTable).values({ prodiId, periodId, jenisId, status: 'draft', deletedAt: new Date() }).returning({ id: tataKelolaTable.id });
    expect(await getTataKelolaQuery(deleted!.id)).toBeNull();

    const [other] = await db.insert(tataKelolaTable).values({ prodiId: otherProdiId, periodId, jenisId, status: 'draft' }).returning({ id: tataKelolaTable.id });
    expect(await getTataKelolaQuery(other!.id)).toBeNull();
  });
});
