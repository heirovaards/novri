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
import { prodiTable } from '../../../db/tables/prodi.table';
import { visiMisiTable } from '../../../db/tables/visi-misi.table';

const { getSessionUser } = vi.hoisted(() => ({ getSessionUser: vi.fn() }));
vi.mock('../../../auth/get-session-user', () => ({ getSessionUser }));

const { getVisiMisiQuery } = await import('./get-visi-misi.query');

const db = getTestDb();
let prodiId: string;
let tsYearId: string;
let periodId: string;

function actor(id: string, roles: SessionUser['roles']): SessionUser {
  return { id, name: `User ${id}`, email: `${id}@test.local`, roles, prodiId, dosenId: null, mustChangePassword: false };
}

async function clearPeriodScopedRows(): Promise<void> {
  await db.delete(evidenceLinkTable);
  await db.delete(fileTable);
  await db.delete(visiMisiTable);
  await clearEntryTables();
}

beforeAll(async () => {
  await seedOrganisation(db);
  await seedAcademicYears(db);
  const [prodi] = await db.select({ id: prodiTable.id }).from(prodiTable).limit(1);
  prodiId = prodi!.id;
  const years = await db.select({ id: academicYearTable.id }).from(academicYearTable).orderBy(academicYearTable.label).limit(5);
  tsYearId = years[4]!.id;
  await createTestUserRow({ id: 'kaprodi-vm-gq', email: 'kaprodi-vm-gq@test.local', name: 'Kaprodi VM GQ' });
});

beforeEach(async () => {
  await clearPeriodScopedRows();
  const [period] = await db.insert(lkpsPeriodTable).values({ prodiId, tsYearId, status: 'open', createdBy: 'kaprodi-vm-gq' }).returning({ id: lkpsPeriodTable.id });
  periodId = period!.id;

  getSessionUser.mockResolvedValue(actor('kaprodi-vm-gq', ['kaprodi']));
});

afterAll(clearPeriodScopedRows);

describe('getVisiMisiQuery', () => {
  it('returns null with no period and with no row yet', async () => {
    expect(await getVisiMisiQuery()).toBeNull();

    await clearEntryTables();
    expect(await getVisiMisiQuery()).toBeNull();
  });

  it('returns the row with its evidence files', async () => {
    const [row] = await db.insert(visiMisiTable).values({ prodiId, periodId, visiPt: 'Visi PT', status: 'draft' }).returning({ id: visiMisiTable.id });
    const [file] = await db
      .insert(fileTable)
      .values({ prodiId, storageKey: 'test/bukti.pdf', originalName: 'bukti.pdf', mime: 'application/pdf', sizeBytes: 10, sha256: 'z', uploadedBy: 'kaprodi-vm-gq' })
      .returning({ id: fileTable.id });
    await db.insert(evidenceLinkTable).values({ fileId: file!.id, entityType: 'visi_misi', entityId: row!.id, slot: 'bukti', createdBy: 'kaprodi-vm-gq' });

    const detail = await getVisiMisiQuery();

    expect(detail).toMatchObject({ id: row!.id, visiPt: 'Visi PT', status: 'draft', rowVersion: 1 });
    expect(detail?.buktiFiles).toEqual([{ id: file!.id, name: 'bukti.pdf', size: 10, mime: 'application/pdf' }]);
  });

  it('ignores a deleted row', async () => {
    await db.insert(visiMisiTable).values({ prodiId, periodId, visiPt: 'Dihapus', status: 'draft', deletedAt: new Date() });

    expect(await getVisiMisiQuery()).toBeNull();
  });
});
