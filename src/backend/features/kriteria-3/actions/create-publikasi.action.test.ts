import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type { SessionUser } from '@shared/types/session-user.type';
import { getTestDb } from '../../../../../tests/helpers/get-test-db';
import { clearEntryTables } from '../../../../../tests/helpers/clear-entry-tables';
import { createTestUserRow } from '../../../../../tests/helpers/create-test-user-row';
import { seedAcademicYears } from '../../../db/seed/seed-academic-years';
import { seedOrganisation } from '../../../db/seed/seed-organisation';
import { academicYearTable } from '../../../db/tables/academic-year.table';
import { dosenTable } from '../../../db/tables/dosen.table';
import { evidenceLinkTable } from '../../../db/tables/evidence-link.table';
import { fileTable } from '../../../db/tables/file.table';
import { lkpsPeriodTable } from '../../../db/tables/lkps-period.table';
import { publikasiTable } from '../../../db/tables/publikasi.table';
import { prodiTable } from '../../../db/tables/prodi.table';

const { getSessionUser } = vi.hoisted(() => ({ getSessionUser: vi.fn() }));
vi.mock('../../../auth/get-session-user', () => ({ getSessionUser }));

const { createPublikasiAction } = await import('./create-publikasi.action');

const db = getTestDb();
let prodiId: string;
let tsYearId: string;
let ts1YearId: string;
let periodId: string;
let ownDosenId: string;
let otherDosenId: string;

function actor(id: string, roles: SessionUser['roles'], dosenId: string | null = null): SessionUser {
  return { id, name: `User ${id}`, email: `${id}@test.local`, roles, prodiId, dosenId, mustChangePassword: false };
}

async function uploadFile(name: string): Promise<string> {
  const [file] = await db
    .insert(fileTable)
    .values({ prodiId, storageKey: `test/${name}`, originalName: name, mime: 'application/pdf', sizeBytes: 100, sha256: name, uploadedBy: 'kaprodi-publikasi-cpa' })
    .returning({ id: fileTable.id });
  return file!.id;
}

async function clearPeriodScopedRows(): Promise<void> {
  await db.delete(evidenceLinkTable);
  await db.delete(fileTable);
  await db.delete(publikasiTable);
  await clearEntryTables();
}

beforeAll(async () => {
  await seedOrganisation(db);
  await seedAcademicYears(db);
  const [prodi] = await db.select({ id: prodiTable.id }).from(prodiTable).limit(1);
  prodiId = prodi!.id;

  const [ts] = await db.select({ id: academicYearTable.id }).from(academicYearTable).where(eq(academicYearTable.startYear, 2025)).limit(1);
  tsYearId = ts!.id;
  const [ts1] = await db.select({ id: academicYearTable.id }).from(academicYearTable).where(eq(academicYearTable.startYear, 2024)).limit(1);
  ts1YearId = ts1!.id;

  await createTestUserRow({ id: 'kaprodi-publikasi-cpa', email: 'kaprodi-publikasi-cpa@test.local', name: 'Kaprodi Publikasi CPA' });
  await createTestUserRow({ id: 'adminprodi-publikasi-cpa', email: 'adminprodi-publikasi-cpa@test.local', name: 'Admin Prodi Publikasi CPA' });
  await createTestUserRow({ id: 'dtpr-publikasi-cpa', email: 'dtpr-publikasi-cpa@test.local', name: 'DTPR Publikasi CPA' });
  await createTestUserRow({ id: 'dosen-only-publikasi-cpa', email: 'dosen-only-publikasi-cpa@test.local', name: 'Test dosen-only-publikasi-cpa' });

  const [own] = await db.insert(dosenTable).values({ prodiId, nidn: '0401019040', nama: 'Dr. Own Publikasi' }).returning({ id: dosenTable.id });
  const [other] = await db.insert(dosenTable).values({ prodiId, nidn: '0401019041', nama: 'Dr. Other Publikasi' }).returning({ id: dosenTable.id });
  ownDosenId = own!.id;
  otherDosenId = other!.id;
});

beforeEach(async () => {
  await clearPeriodScopedRows();
  const [period] = await db
    .insert(lkpsPeriodTable)
    .values({ prodiId, tsYearId, status: 'open', createdBy: 'kaprodi-publikasi-cpa' })
    .returning({ id: lkpsPeriodTable.id });
  periodId = period!.id;

  getSessionUser.mockResolvedValue(actor('adminprodi-publikasi-cpa', ['admin_prodi']));
});

afterAll(async () => {
  await clearPeriodScopedRows();
  await db.delete(dosenTable);
});

describe('createPublikasiAction', () => {
  it('creates a draft with only Nama DTPR, Judul and Tahun Terbit', async () => {
    const result = await createPublikasiAction({ intent: 'draft', dosenId: ownDosenId, judul: 'Deteksi Anomali Jaringan', academicYearId: ts1YearId });

    expect(result).toMatchObject({ ok: true, data: { status: 'draft', rowVersion: 1 } });
    const [row] = await db.select().from(publikasiTable);
    expect(row).toMatchObject({ prodiId, dosenId: ownDosenId, judul: 'Deteksi Anomali Jaringan', academicYearId: ts1YearId, ownerDosenId: ownDosenId });
  });

  it('submits once Jenis Publikasi and Link Bukti are present', async () => {
    const fileId = await uploadFile('bukti-publikasi.pdf');

    const result = await createPublikasiAction({
      intent: 'submit',
      dosenId: ownDosenId,
      judul: 'Deteksi Anomali Jaringan',
      academicYearId: ts1YearId,
      jenis: 'S2',
      buktiFileIds: [fileId],
    });

    expect(result).toMatchObject({ ok: true, data: { status: 'submitted' } });
  });

  it("auto-verifies a Kaprodi's own submission (D-12)", async () => {
    getSessionUser.mockResolvedValue(actor('kaprodi-publikasi-cpa', ['kaprodi']));
    const fileId = await uploadFile('bukti-kaprodi.pdf');

    const result = await createPublikasiAction({
      intent: 'submit',
      dosenId: ownDosenId,
      judul: 'Deteksi Anomali Jaringan',
      academicYearId: ts1YearId,
      jenis: 'S2',
      buktiFileIds: [fileId],
    });

    expect(result).toMatchObject({ ok: true, data: { status: 'verified' } });
  });

  it('refuses "Ajukan" without Link Bukti (V-02)', async () => {
    const result = await createPublikasiAction({ intent: 'submit', dosenId: ownDosenId, judul: 'Deteksi Anomali Jaringan', academicYearId: ts1YearId, jenis: 'S2' });

    expect(result).toMatchObject({ ok: false, code: 'VALIDATION_FAILED' });
    if (result.ok) return;
    expect(result.violations).toContainEqual(expect.objectContaining({ ruleId: 'V-02', severity: 'error' }));
  });

  it('refuses "Ajukan" without Jenis Publikasi, at the schema', async () => {
    const fileId = await uploadFile('bukti-nojenis.pdf');
    const result = await createPublikasiAction({ intent: 'submit', dosenId: ownDosenId, judul: 'Deteksi Anomali Jaringan', academicYearId: ts1YearId, buktiFileIds: [fileId] });

    expect(result).toMatchObject({ ok: false, code: 'INVALID_INPUT' });
  });

  it('lets a DTPR create an entry for their own Dosen and for another (D-21 dropped per-owner limits)', async () => {
    getSessionUser.mockResolvedValue(actor('dtpr-publikasi-cpa', ['dtpr'], ownDosenId));

    const own = await createPublikasiAction({ intent: 'draft', dosenId: ownDosenId, judul: 'Deteksi Anomali Jaringan', academicYearId: ts1YearId });
    expect(own).toMatchObject({ ok: true, data: { status: 'draft' } });

    const forOther = await createPublikasiAction({ intent: 'draft', dosenId: otherDosenId, judul: 'Riset Lain', academicYearId: ts1YearId });
    expect(forOther).toMatchObject({ ok: true });
  });

  it('allows every signed-in role and refuses an absent session', async () => {
    getSessionUser.mockResolvedValue(actor('dosen-only-publikasi-cpa', ['dosen']));
    expect(await createPublikasiAction({ intent: 'draft', dosenId: ownDosenId, judul: 'Deteksi Anomali Jaringan', academicYearId: ts1YearId })).toMatchObject({ ok: true });

    getSessionUser.mockResolvedValue(null);
    expect(await createPublikasiAction({ intent: 'draft', dosenId: ownDosenId, judul: 'Deteksi Anomali Jaringan', academicYearId: ts1YearId })).toMatchObject({ ok: false, code: 'UNAUTHENTICATED' });
  });

  it('refuses a locked period and a missing one', async () => {
    await db.update(lkpsPeriodTable).set({ status: 'locked', lockedAt: new Date() }).where(eq(lkpsPeriodTable.id, periodId));
    expect(await createPublikasiAction({ intent: 'draft', dosenId: ownDosenId, judul: 'Deteksi Anomali Jaringan', academicYearId: ts1YearId })).toMatchObject({ ok: false, code: 'PERIOD_LOCKED' });

    await clearEntryTables();
    expect(await createPublikasiAction({ intent: 'draft', dosenId: ownDosenId, judul: 'Deteksi Anomali Jaringan', academicYearId: ts1YearId })).toMatchObject({ ok: false, code: 'NO_ACTIVE_PERIOD' });
  });
});
