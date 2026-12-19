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
import { fileTable } from '../../../db/tables/file.table';
import { lkpsPeriodTable } from '../../../db/tables/lkps-period.table';
import { prodiTable } from '../../../db/tables/prodi.table';
import { refOptionTable } from '../../../db/tables/ref-option.table';
import { tataKelolaTable } from '../../../db/tables/tata-kelola.table';

const { getSessionUser } = vi.hoisted(() => ({ getSessionUser: vi.fn() }));
vi.mock('../../../auth/get-session-user', () => ({ getSessionUser }));

const { listTataKelolaQuery } = await import('./list-tata-kelola.query');

const db = getTestDb();
let prodiId: string;
let tsYearId: string;
let periodId: string;
let jenisA: string;
let jenisB: string;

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

  const jenisRows = await db.select({ id: refOptionTable.id }).from(refOptionTable).where(eq(refOptionTable.type, 'jenis_tata_kelola')).orderBy(refOptionTable.sort).limit(2);
  jenisA = jenisRows[0]!.id;
  jenisB = jenisRows[1]!.id;

  await createTestUserRow({ id: 'kaprodi-tk-lq', email: 'kaprodi-tk-lq@test.local', name: 'Kaprodi TK LQ' });
  await createTestUserRow({ id: 'dosen-tk-lq', email: 'dosen-tk-lq@test.local', name: 'Dosen TK LQ' });
});

beforeEach(async () => {
  await clearPeriodScopedRows();
  const [period] = await db.insert(lkpsPeriodTable).values({ prodiId, tsYearId, status: 'open', createdBy: 'kaprodi-tk-lq' }).returning({ id: lkpsPeriodTable.id });
  periodId = period!.id;

  getSessionUser.mockResolvedValue(actor('kaprodi-tk-lq', ['kaprodi']));
});

afterAll(clearPeriodScopedRows);

describe('listTataKelolaQuery', () => {
  it('returns an empty list with no period and with no rows', async () => {
    await clearEntryTables();
    expect(await listTataKelolaQuery()).toEqual([]);
  });

  it('orders by ref_option.sort, then Nama Sistem A-Z within the same Jenis, custom labels last', async () => {
    const [refZ] = await db.insert(tataKelolaTable).values({ prodiId, periodId, jenisId: jenisA, namaSistem: 'Zeta', status: 'verified' }).returning({ id: tataKelolaTable.id });
    const [refA] = await db.insert(tataKelolaTable).values({ prodiId, periodId, jenisId: jenisA, namaSistem: 'Alpha', status: 'verified' }).returning({ id: tataKelolaTable.id });
    const [refB] = await db.insert(tataKelolaTable).values({ prodiId, periodId, jenisId: jenisB, namaSistem: 'Beta', status: 'verified' }).returning({ id: tataKelolaTable.id });
    const [customB] = await db.insert(tataKelolaTable).values({ prodiId, periodId, jenisCustom: 'Lainnya B', namaSistem: 'Sistem B', status: 'verified' }).returning({ id: tataKelolaTable.id });
    const [customA] = await db.insert(tataKelolaTable).values({ prodiId, periodId, jenisCustom: 'Lainnya A', namaSistem: 'Sistem A', status: 'verified' }).returning({ id: tataKelolaTable.id });

    const rows = await listTataKelolaQuery();

    expect(rows.map((row) => row.id)).toEqual([refA!.id, refZ!.id, refB!.id, customA!.id, customB!.id]);
    expect(rows.find((row) => row.id === refA!.id)).toMatchObject({ status: 'verified', evidenceCount: 0, jenisLabel: expect.any(String) });
  });

  it("leaves out another period's row and a deleted row", async () => {
    await db.insert(tataKelolaTable).values({ prodiId, periodId, jenisId: jenisA, namaSistem: 'Dihapus', status: 'draft', deletedAt: new Date() });
    const [otherTsYear] = await db.select({ id: academicYearTable.id }).from(academicYearTable).where(eq(academicYearTable.startYear, 2024)).limit(1);
    const [otherPeriod] = await db.insert(lkpsPeriodTable).values({ prodiId, tsYearId: otherTsYear!.id, status: 'locked', createdBy: 'kaprodi-tk-lq' }).returning({ id: lkpsPeriodTable.id });
    await db.insert(tataKelolaTable).values({ prodiId, periodId: otherPeriod!.id, jenisId: jenisA, namaSistem: 'Periode Lain', status: 'draft' });

    expect(await listTataKelolaQuery()).toEqual([]);
  });

  it('counts linked evidence files', async () => {
    const [row] = await db.insert(tataKelolaTable).values({ prodiId, periodId, jenisId: jenisA, namaSistem: 'SIAKAD', status: 'draft' }).returning({ id: tataKelolaTable.id });
    const [file] = await db
      .insert(fileTable)
      .values({ prodiId, storageKey: 'test/bukti.pdf', originalName: 'bukti.pdf', mime: 'application/pdf', sizeBytes: 10, sha256: 'x', uploadedBy: 'kaprodi-tk-lq' })
      .returning({ id: fileTable.id });
    await db.insert(evidenceLinkTable).values({ fileId: file!.id, entityType: 'tata_kelola', entityId: row!.id, slot: 'bukti', createdBy: 'kaprodi-tk-lq' });

    const rows = await listTataKelolaQuery();
    expect(rows[0]).toMatchObject({ evidenceCount: 1 });
  });

  it('allows every signed-in role and turns an unauthenticated reader away', async () => {
    getSessionUser.mockResolvedValue(actor('dosen-tk-lq', ['dosen']));

    await expect(listTataKelolaQuery()).resolves.toBeDefined();

    getSessionUser.mockResolvedValue(null);
    await expect(listTataKelolaQuery()).rejects.toThrow();
  });
});
