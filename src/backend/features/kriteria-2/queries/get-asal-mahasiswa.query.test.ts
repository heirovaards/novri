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
import { fakultasTable } from '../../../db/tables/fakultas.table';
import { fileTable } from '../../../db/tables/file.table';
import { lkpsPeriodTable } from '../../../db/tables/lkps-period.table';
import { mhsAsalTable } from '../../../db/tables/mhs-asal.table';
import { mhsAsalTahunTable } from '../../../db/tables/mhs-asal-tahun.table';
import { prodiTable } from '../../../db/tables/prodi.table';

const { getSessionUser } = vi.hoisted(() => ({ getSessionUser: vi.fn() }));
vi.mock('../../../auth/get-session-user', () => ({ getSessionUser }));

const { getAsalMahasiswaQuery } = await import('./get-asal-mahasiswa.query');

const db = getTestDb();
let prodiId: string;
let tsYearId: string;
let otherProdiId: string;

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
  tsYearId = ts!.id;

  await createTestUserRow({ id: 'kaprodi-asal-gsa', email: 'kaprodi-asal-gsa@test.local', name: 'Kaprodi Asal GSA' });

  const [fakultas] = await db.select({ id: fakultasTable.id }).from(fakultasTable).limit(1);
  const [otherProdi] = await db
    .insert(prodiTable)
    .values({ nama: 'Prodi Lain GSA', kode: 'LAIN-GSA', fakultasId: fakultas!.id, jenjang: 'S1' })
    .returning({ id: prodiTable.id });
  otherProdiId = otherProdi!.id;
});

beforeEach(async () => {
  await clearPeriodScopedRows();
  await db.insert(lkpsPeriodTable).values({ prodiId, tsYearId, status: 'open', createdBy: 'kaprodi-asal-gsa' });

  getSessionUser.mockResolvedValue(actor('kaprodi-asal-gsa', ['kaprodi']));
});

afterAll(async () => {
  await clearPeriodScopedRows();
  await db.delete(prodiTable).where(eq(prodiTable.id, otherProdiId));
});

describe('getAsalMahasiswaQuery', () => {
  it('returns the row with its years and evidence files', async () => {
    const [row] = await db.insert(mhsAsalTable).values({ prodiId, kategori: 'provinsi_lain', rincian: 'Jawa Barat', status: 'draft' }).returning({ id: mhsAsalTable.id });
    await db.insert(mhsAsalTahunTable).values({ mhsAsalId: row!.id, academicYearId: tsYearId, jumlah: 4 });
    const [file] = await db
      .insert(fileTable)
      .values({ prodiId, storageKey: 'test/bukti.pdf', originalName: 'bukti.pdf', mime: 'application/pdf', sizeBytes: 10, sha256: 'y', uploadedBy: 'kaprodi-asal-gsa' })
      .returning({ id: fileTable.id });
    await db.insert(evidenceLinkTable).values({ fileId: file!.id, entityType: 'mhs_asal', entityId: row!.id, slot: 'bukti', createdBy: 'kaprodi-asal-gsa' });

    const detail = await getAsalMahasiswaQuery(row!.id);

    expect(detail).toMatchObject({
      id: row!.id,
      kategori: 'provinsi_lain',
      rincian: 'Jawa Barat',
      years: { [tsYearId]: 4 },
      status: 'draft',
      rowVersion: 1,
    });
    expect(detail?.buktiFiles).toEqual([{ id: file!.id, name: 'bukti.pdf', size: 10, mime: 'application/pdf' }]);
  });

  it('returns null for an unknown id, a deleted row and another prodi’s row', async () => {
    expect(await getAsalMahasiswaQuery('11111111-1111-4111-8111-111111111111')).toBeNull();

    const [deleted] = await db.insert(mhsAsalTable).values({ prodiId, kategori: 'kota_sama', status: 'draft', deletedAt: new Date() }).returning({ id: mhsAsalTable.id });
    expect(await getAsalMahasiswaQuery(deleted!.id)).toBeNull();

    const [other] = await db.insert(mhsAsalTable).values({ prodiId: otherProdiId, kategori: 'kota_sama', status: 'draft' }).returning({ id: mhsAsalTable.id });
    expect(await getAsalMahasiswaQuery(other!.id)).toBeNull();
  });
});
