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
import { fleksibilitasTable } from '../../../db/tables/fleksibilitas.table';
import { fleksibilitasTahunTable } from '../../../db/tables/fleksibilitas-tahun.table';
import { lkpsPeriodTable } from '../../../db/tables/lkps-period.table';
import { prodiTable } from '../../../db/tables/prodi.table';
import { refOptionTable } from '../../../db/tables/ref-option.table';

const { getSessionUser } = vi.hoisted(() => ({ getSessionUser: vi.fn() }));
vi.mock('../../../auth/get-session-user', () => ({ getSessionUser }));

const { listFleksibilitasPembelajaranQuery } = await import('./list-fleksibilitas-pembelajaran.query');

const db = getTestDb();
let prodiId: string;
let tsYearId: string;
let ts2YearId: string;
let bentukId: string;
let bentukLabel: string;

function actor(id: string, roles: SessionUser['roles']): SessionUser {
  return { id, name: `User ${id}`, email: `${id}@test.local`, roles, prodiId, dosenId: null, mustChangePassword: false };
}

async function clearPeriodScopedRows(): Promise<void> {
  await db.delete(evidenceLinkTable);
  await db.delete(fileTable);
  await db.delete(fleksibilitasTahunTable);
  await db.delete(fleksibilitasTable);
  await clearEntryTables();
}

beforeAll(async () => {
  await seedOrganisation(db);
  await seedAcademicYears(db);
  await seedReferenceLists(db);
  const [prodi] = await db.select({ id: prodiTable.id }).from(prodiTable).limit(1);
  prodiId = prodi!.id;
  const [ts] = await db.select({ id: academicYearTable.id }).from(academicYearTable).where(eq(academicYearTable.startYear, 2025)).limit(1);
  const [ts2] = await db.select({ id: academicYearTable.id }).from(academicYearTable).where(eq(academicYearTable.startYear, 2023)).limit(1);
  tsYearId = ts!.id;
  ts2YearId = ts2!.id;
  const [bentuk] = await db.select({ id: refOptionTable.id, label: refOptionTable.label }).from(refOptionTable).where(eq(refOptionTable.type, 'bentuk_pembelajaran')).limit(1);
  bentukId = bentuk!.id;
  bentukLabel = bentuk!.label;

  await createTestUserRow({ id: 'kaprodi-flx-lsa', email: 'kaprodi-flx-lsa@test.local', name: 'Kaprodi Fleksibilitas LSA' });
  await createTestUserRow({ id: 'dosen-flx-lsa', email: 'dosen-flx-lsa@test.local', name: 'Dosen Fleksibilitas LSA' });
});

beforeEach(async () => {
  await clearPeriodScopedRows();
  await db.insert(lkpsPeriodTable).values({ prodiId, tsYearId, status: 'open', createdBy: 'kaprodi-flx-lsa' });

  getSessionUser.mockResolvedValue(actor('kaprodi-flx-lsa', ['kaprodi']));
});

afterAll(clearPeriodScopedRows);

describe('listFleksibilitasPembelajaranQuery', () => {
  it('returns an empty list with no period and with no rows', async () => {
    await clearEntryTables();
    expect(await listFleksibilitasPembelajaranQuery()).toEqual([]);
  });

  it('orders reference rows by ref_option.sort, then custom labels alphabetically, and resolves TS-2/TS-1/TS', async () => {
    const [refRow] = await db.insert(fleksibilitasTable).values({ prodiId, bentukId, status: 'verified' }).returning({ id: fleksibilitasTable.id });
    await db.insert(fleksibilitasTable).values({ prodiId, labelCustom: 'Kelas Daring', status: 'draft' });
    await db.insert(fleksibilitasTable).values({ prodiId, labelCustom: 'Blended Learning', status: 'draft' });
    await db.insert(fleksibilitasTahunTable).values({ fleksibilitasId: refRow!.id, academicYearId: ts2YearId, jumlah: 15 });

    const rows = await listFleksibilitasPembelajaranQuery();

    expect(rows.map((row) => row.label)).toEqual([bentukLabel, 'Blended Learning', 'Kelas Daring']);
    expect(rows[0]).toMatchObject({ bentukId, ts2: 15, ts1: null, ts: null, status: 'verified', evidenceCount: 0 });
  });

  it('counts linked evidence files', async () => {
    const [row] = await db.insert(fleksibilitasTable).values({ prodiId, labelCustom: 'RPL Mandiri', status: 'draft' }).returning({ id: fleksibilitasTable.id });
    const [file] = await db
      .insert(fileTable)
      .values({ prodiId, storageKey: 'test/bukti.pdf', originalName: 'bukti.pdf', mime: 'application/pdf', sizeBytes: 10, sha256: 'x', uploadedBy: 'kaprodi-flx-lsa' })
      .returning({ id: fileTable.id });
    await db.insert(evidenceLinkTable).values({ fileId: file!.id, entityType: 'fleksibilitas', entityId: row!.id, slot: 'bukti', createdBy: 'kaprodi-flx-lsa' });

    const rows = await listFleksibilitasPembelajaranQuery();
    expect(rows[0]).toMatchObject({ evidenceCount: 1 });
  });

  it('leaves out a deleted row', async () => {
    await db.insert(fleksibilitasTable).values({ prodiId, labelCustom: 'Dihapus', status: 'draft', deletedAt: new Date() });

    expect(await listFleksibilitasPembelajaranQuery()).toEqual([]);
  });

  it('allows every signed-in role and turns an unauthenticated reader away', async () => {
    getSessionUser.mockResolvedValue(actor('dosen-flx-lsa', ['dosen']));

    await expect(listFleksibilitasPembelajaranQuery()).resolves.toBeDefined();

    getSessionUser.mockResolvedValue(null);
    await expect(listFleksibilitasPembelajaranQuery()).rejects.toThrow();
  });
});
