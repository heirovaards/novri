import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type { SessionUser } from '@shared/types/session-user.type';
import { getTestDb } from '../../../../../tests/helpers/get-test-db';
import { clearEntryTables } from '../../../../../tests/helpers/clear-entry-tables';
import { createTestUserRow } from '../../../../../tests/helpers/create-test-user-row';
import { seedOrganisation } from '../../../db/seed/seed-organisation';
import { seedAcademicYears } from '../../../db/seed/seed-academic-years';
import { academicYearTable } from '../../../db/tables/academic-year.table';
import { dosenTable } from '../../../db/tables/dosen.table';
import { evidenceLinkTable } from '../../../db/tables/evidence-link.table';
import { fileTable } from '../../../db/tables/file.table';
import { kurikulumPemetaanTable } from '../../../db/tables/kurikulum-pemetaan.table';
import { lkpsPeriodTable } from '../../../db/tables/lkps-period.table';
import { mataKuliahTable } from '../../../db/tables/mata-kuliah.table';
import { mkDosenTable } from '../../../db/tables/mk-dosen.table';
import { pengembanganDtprTable } from '../../../db/tables/pengembangan-dtpr.table';
import { prodiTable } from '../../../db/tables/prodi.table';

const { getSessionUser } = vi.hoisted(() => ({ getSessionUser: vi.fn() }));
vi.mock('../../../auth/get-session-user', () => ({ getSessionUser }));

const { getMyTasksQuery } = await import('./get-my-tasks.query');

const db = getTestDb();
let prodiId: string;
let tsYearId: string;
let periodId: string;
let dosenId: string;

function actor(id: string, roles: SessionUser['roles'], dosenIdValue: string | null): SessionUser {
  return { id, name: `User ${id}`, email: `${id}@test.local`, roles, prodiId, dosenId: dosenIdValue, mustChangePassword: false };
}

async function clearAll(): Promise<void> {
  await db.delete(evidenceLinkTable);
  await db.delete(fileTable);
  await db.delete(pengembanganDtprTable);
  await db.delete(mkDosenTable);
  await db.delete(mataKuliahTable);
  await db.delete(kurikulumPemetaanTable);
  await db.delete(dosenTable);
  await clearEntryTables();
}

beforeAll(async () => {
  await seedOrganisation(db);
  await seedAcademicYears(db);
  const [prodi] = await db.select({ id: prodiTable.id }).from(prodiTable).limit(1);
  prodiId = prodi!.id;
  await createTestUserRow({ id: 'dtpr-mytasks', email: 'dtpr-mytasks@test.local', name: 'DTPR My Tasks' });

  const [tsYear] = await db.select().from(academicYearTable).where(eq(academicYearTable.startYear, 2025)).limit(1);
  tsYearId = tsYear!.id;
});

beforeEach(async () => {
  await clearAll();
  const [period] = await db.insert(lkpsPeriodTable).values({ prodiId, tsYearId, status: 'open', createdBy: 'dtpr-mytasks' }).returning({ id: lkpsPeriodTable.id });
  periodId = period!.id;
  const [dosen] = await db.insert(dosenTable).values({ prodiId, nidn: '1000000301', nama: '[Dosen My Tasks 1]' }).returning({ id: dosenTable.id });
  dosenId = dosen!.id;

  getSessionUser.mockResolvedValue(actor('dtpr-mytasks', ['dtpr'], dosenId));
});

afterAll(clearAll);

describe('getMyTasksQuery', () => {
  it('returns null without a linked Dosen', async () => {
    getSessionUser.mockResolvedValue(actor('dtpr-mytasks', ['dtpr'], null));
    expect(await getMyTasksQuery()).toBeNull();
  });

  it('returns null with no active period', async () => {
    await clearEntryTables();
    expect(await getMyTasksQuery()).toBeNull();
  });

  it('lists only this Dosen’s own returned, draft and missing-evidence rows', async () => {
    // Someone else's row — must never appear.
    const [otherDosen] = await db.insert(dosenTable).values({ prodiId, nidn: '1000000302', nama: '[Dosen My Tasks 2]' }).returning({ id: dosenTable.id });
    await db.insert(pengembanganDtprTable).values({ prodiId, ownerDosenId: otherDosen!.id, dosenId: otherDosen!.id, academicYearId: tsYearId, status: 'draft' });

    // Returned, no evidence: counts in both `returned` and `missingEvidence`.
    await db.insert(pengembanganDtprTable).values({ prodiId, ownerDosenId: dosenId, dosenId, academicYearId: tsYearId, status: 'returned', returnNote: 'Mohon lengkapi keterangan.' });

    // Draft, no evidence: counts in both `drafts` and `missingEvidence`.
    await db.insert(pengembanganDtprTable).values({ prodiId, ownerDosenId: dosenId, dosenId, academicYearId: tsYearId, status: 'draft' });

    // Verified, with evidence: appears nowhere.
    const [verified] = await db
      .insert(pengembanganDtprTable)
      .values({ prodiId, ownerDosenId: dosenId, dosenId, academicYearId: tsYearId, status: 'verified', keterangan: '[Keterangan Lengkap]' })
      .returning({ id: pengembanganDtprTable.id });
    const [file] = await db
      .insert(fileTable)
      .values({ prodiId, storageKey: 'test/bukti.pdf', originalName: 'bukti.pdf', mime: 'application/pdf', sizeBytes: 10, sha256: 'mt', uploadedBy: 'dtpr-mytasks' })
      .returning({ id: fileTable.id });
    await db.insert(evidenceLinkTable).values({ fileId: file!.id, entityType: 'pengembangan_dtpr', entityId: verified!.id, slot: 'bukti', createdBy: 'dtpr-mytasks' });

    const result = await getMyTasksQuery();

    expect(result?.returned).toHaveLength(1);
    expect(result?.returned[0]?.returnNoteExcerpt).toBe('Mohon lengkapi keterangan.');
    expect(result?.returned[0]?.tableCode).toBe('3.A.3');
    expect(result?.drafts).toHaveLength(1);
    expect(result?.missingEvidence).toHaveLength(2);
    expect(result?.pengampuNote).toBeNull();
  });

  it('notes an unmapped own Mata Kuliah', async () => {
    const [mk] = await db.insert(mataKuliahTable).values({ prodiId, kode: 'SI101', nama: '[Mata Kuliah 1]', sks: 3, semester: 1 }).returning({ id: mataKuliahTable.id });
    await db.insert(mkDosenTable).values({ mataKuliahId: mk!.id, dosenId });

    const result = await getMyTasksQuery();

    expect(result?.pengampuNote).toContain('SI101');
    expect(result?.pengampuNote).toContain('1');
  });

  it('notes a returned curriculum mapping even with nothing unmapped', async () => {
    const [mk] = await db.insert(mataKuliahTable).values({ prodiId, kode: 'SI102', nama: '[Mata Kuliah 2]', sks: 3, semester: 1 }).returning({ id: mataKuliahTable.id });
    await db.insert(mkDosenTable).values({ mataKuliahId: mk!.id, dosenId });
    await db.insert(kurikulumPemetaanTable).values({ prodiId, periodId, status: 'returned', returnNote: 'Perbaiki pemetaan.' });

    const result = await getMyTasksQuery();

    expect(result?.pengampuNote).toContain('dikembalikan');
  });

  it('returns null for Admin Sistem without a linked Dosen and turns a caller with no roles away', async () => {
    await createTestUserRow({ id: 'adminsistem-mytasks', email: 'adminsistem-mytasks@test.local', name: 'Admin Sistem My Tasks' });
    getSessionUser.mockResolvedValue(actor('adminsistem-mytasks', ['admin_sistem'], null));
    expect(await getMyTasksQuery()).toBeNull();

    getSessionUser.mockResolvedValue(actor('adminsistem-mytasks', [], null));
    await expect(getMyTasksQuery()).rejects.toThrow();
  });
});
