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
import { dosenTable } from '../../../db/tables/dosen.table';
import { evidenceLinkTable } from '../../../db/tables/evidence-link.table';
import { fileTable } from '../../../db/tables/file.table';
import { hkiTable } from '../../../db/tables/hki.table';
import { lkpsPeriodTable } from '../../../db/tables/lkps-period.table';
import { prodiTable } from '../../../db/tables/prodi.table';
import { refOptionTable } from '../../../db/tables/ref-option.table';

const { getSessionUser } = vi.hoisted(() => ({ getSessionUser: vi.fn() }));
vi.mock('../../../auth/get-session-user', () => ({ getSessionUser }));

const { listHkiPkmQuery } = await import('./list-hki-pkm.query');

const db = getTestDb();
let prodiId: string;
let tsYearId: string;
let ts1YearId: string;
let dosenAId: string;
let dosenBId: string;
let jenisHkiId: string;

function actor(id: string, roles: SessionUser['roles'], dosenId: string | null = null): SessionUser {
  return { id, name: `User ${id}`, email: `${id}@test.local`, roles, prodiId, dosenId, mustChangePassword: false };
}

async function clearPeriodScopedRows(): Promise<void> {
  await db.delete(evidenceLinkTable);
  await db.delete(fileTable);
  await db.delete(hkiTable);
  await clearEntryTables();
}

async function insertHki(judul: string, dosenId: string, academicYearId: string, kind: 'penelitian' | 'pkm' = 'pkm'): Promise<string> {
  const [row] = await db.insert(hkiTable).values({ prodiId, kind, judul, dosenId, academicYearId, jenisId: jenisHkiId, ownerDosenId: dosenId, status: 'draft' }).returning({ id: hkiTable.id });
  return row!.id;
}

beforeAll(async () => {
  await seedOrganisation(db);
  await seedAcademicYears(db);
  await seedReferenceLists(db);
  const [prodi] = await db.select({ id: prodiTable.id }).from(prodiTable).limit(1);
  prodiId = prodi!.id;
  const [ts] = await db.select({ id: academicYearTable.id }).from(academicYearTable).where(eq(academicYearTable.startYear, 2025)).limit(1);
  tsYearId = ts!.id;
  const [ts1] = await db.select({ id: academicYearTable.id }).from(academicYearTable).where(eq(academicYearTable.startYear, 2024)).limit(1);
  ts1YearId = ts1!.id;

  const [jenis] = await db.select({ id: refOptionTable.id }).from(refOptionTable).where(eq(refOptionTable.type, 'jenis_hki')).orderBy(refOptionTable.sort).limit(1);
  jenisHkiId = jenis!.id;

  await createTestUserRow({ id: 'kaprodi-hki-pkm-lq', email: 'kaprodi-hki-pkm-lq@test.local', name: 'Kaprodi Hki PkM LQ' });

  const [a] = await db.insert(dosenTable).values({ prodiId, nidn: '0401019120', nama: 'Dr. Awal Hki PkM' }).returning({ id: dosenTable.id });
  const [b] = await db.insert(dosenTable).values({ prodiId, nidn: '0401019121', nama: 'Dr. Zulu Hki PkM' }).returning({ id: dosenTable.id });
  dosenAId = a!.id;
  dosenBId = b!.id;
});

beforeEach(async () => {
  await clearPeriodScopedRows();
  await db.insert(lkpsPeriodTable).values({ prodiId, tsYearId, status: 'open', createdBy: 'kaprodi-hki-pkm-lq' });

  getSessionUser.mockResolvedValue(actor('kaprodi-hki-pkm-lq', ['kaprodi']));
});

afterAll(async () => {
  await clearPeriodScopedRows();
  await db.delete(dosenTable);
});

describe('listHkiPkmQuery', () => {
  it('returns an empty list with no rows', async () => {
    expect(await listHkiPkmQuery()).toEqual([]);
  });

  it('orders by Tahun, then Judul', async () => {
    await insertHki('Judul Z PkM', dosenAId, tsYearId);
    await insertHki('Judul B PkM', dosenBId, ts1YearId);
    await insertHki('Judul A PkM', dosenAId, ts1YearId);

    const rows = await listHkiPkmQuery();
    expect(rows.map((row) => row.judul)).toEqual(['Judul A PkM', 'Judul B PkM', 'Judul Z PkM']);
  });

  it('counts evidence files', async () => {
    const id = await insertHki('Judul Lengkap PkM', dosenAId, ts1YearId);

    const [file] = await db
      .insert(fileTable)
      .values({ prodiId, storageKey: 'test/bukti-pkm.pdf', originalName: 'bukti-pkm.pdf', mime: 'application/pdf', sizeBytes: 10, sha256: 'x', uploadedBy: 'kaprodi-hki-pkm-lq' })
      .returning({ id: fileTable.id });
    await db.insert(evidenceLinkTable).values({ fileId: file!.id, entityType: 'hki', entityId: id, slot: 'bukti', createdBy: 'kaprodi-hki-pkm-lq' });

    const [row] = await listHkiPkmQuery();
    expect(row).toMatchObject({ buktiCount: 1 });
  });

  it('leaves out a 3.C.3 Penelitian row and a deleted row', async () => {
    await insertHki('HKI Penelitian', dosenAId, ts1YearId, 'penelitian');
    const deletedId = await insertHki('Dihapus', dosenAId, ts1YearId);
    await db.update(hkiTable).set({ deletedAt: new Date() }).where(eq(hkiTable.id, deletedId));

    expect(await listHkiPkmQuery()).toEqual([]);
  });

  it('shows every Dosen’s rows to a DTPR as well (D-21 removed per-owner filtering)', async () => {
    await insertHki('Milik A PkM', dosenAId, ts1YearId);
    await insertHki('Milik B PkM', dosenBId, ts1YearId);

    getSessionUser.mockResolvedValue(actor('dtpr-a-hki-pkm', ['dtpr'], dosenAId));
    const rows = await listHkiPkmQuery();
    expect(rows).toHaveLength(2);
    expect(rows.map((row) => row.judul)).toEqual(expect.arrayContaining(['Milik A PkM', 'Milik B PkM']));
  });
});
