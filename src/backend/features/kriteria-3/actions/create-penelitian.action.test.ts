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
import { dosenYearTable } from '../../../db/tables/dosen-year.table';
import { evidenceLinkTable } from '../../../db/tables/evidence-link.table';
import { fileTable } from '../../../db/tables/file.table';
import { lkpsPeriodTable } from '../../../db/tables/lkps-period.table';
import { refOptionTable } from '../../../db/tables/ref-option.table';
import { tridharmaDanaTable } from '../../../db/tables/tridharma-dana.table';
import { tridharmaDosenTable } from '../../../db/tables/tridharma-dosen.table';
import { tridharmaMahasiswaTable } from '../../../db/tables/tridharma-mahasiswa.table';
import { tridharmaTable } from '../../../db/tables/tridharma.table';
import { prodiTable } from '../../../db/tables/prodi.table';

const { getSessionUser } = vi.hoisted(() => ({ getSessionUser: vi.fn() }));
vi.mock('../../../auth/get-session-user', () => ({ getSessionUser }));

const { createPenelitianAction } = await import('./create-penelitian.action');

const db = getTestDb();
let prodiId: string;
let tsYearId: string;
let periodId: string;
let ownDosenId: string;
let otherDosenId: string;
let jenisHibahId: string;

function actor(id: string, roles: SessionUser['roles'], dosenId: string | null = null): SessionUser {
  return { id, name: `User ${id}`, email: `${id}@test.local`, roles, prodiId, dosenId, mustChangePassword: false };
}

async function uploadFile(name: string): Promise<string> {
  const [file] = await db
    .insert(fileTable)
    .values({ prodiId, storageKey: `test/${name}`, originalName: name, mime: 'application/pdf', sizeBytes: 100, sha256: name, uploadedBy: 'kaprodi-penelitian-cpa' })
    .returning({ id: fileTable.id });
  return file!.id;
}

async function clearPeriodScopedRows(): Promise<void> {
  await db.delete(evidenceLinkTable);
  await db.delete(fileTable);
  await db.delete(tridharmaDanaTable);
  await db.delete(tridharmaMahasiswaTable);
  await db.delete(tridharmaDosenTable);
  await db.delete(tridharmaTable);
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

  const [jenis] = await db.select({ id: refOptionTable.id }).from(refOptionTable).where(eq(refOptionTable.type, 'jenis_hibah')).orderBy(refOptionTable.sort).limit(1);
  jenisHibahId = jenis!.id;

  await createTestUserRow({ id: 'kaprodi-penelitian-cpa', email: 'kaprodi-penelitian-cpa@test.local', name: 'Kaprodi Penelitian CPA' });
  await createTestUserRow({ id: 'adminprodi-penelitian-cpa', email: 'adminprodi-penelitian-cpa@test.local', name: 'Admin Prodi Penelitian CPA' });
  await createTestUserRow({ id: 'dtpr-penelitian-cpa', email: 'dtpr-penelitian-cpa@test.local', name: 'DTPR Penelitian CPA' });
  await createTestUserRow({ id: 'dosen-only-cpa', email: 'dosen-only-cpa@test.local', name: 'Test dosen-only-cpa' });

  const [own] = await db.insert(dosenTable).values({ prodiId, nidn: '0401019030', nama: 'Dr. Own Penelitian' }).returning({ id: dosenTable.id });
  const [other] = await db.insert(dosenTable).values({ prodiId, nidn: '0401019031', nama: 'Dr. Other Penelitian' }).returning({ id: dosenTable.id });
  ownDosenId = own!.id;
  otherDosenId = other!.id;

  // Flagged DTPR at the TS year, so a funded submission does not also trip V-17b's warning.
  await db.insert(dosenYearTable).values({ dosenId: ownDosenId, academicYearId: tsYearId, isDtpr: true });
});

beforeEach(async () => {
  await clearPeriodScopedRows();
  const [period] = await db
    .insert(lkpsPeriodTable)
    .values({ prodiId, tsYearId, status: 'open', createdBy: 'kaprodi-penelitian-cpa' })
    .returning({ id: lkpsPeriodTable.id });
  periodId = period!.id;

  getSessionUser.mockResolvedValue(actor('adminprodi-penelitian-cpa', ['admin_prodi']));
});

afterAll(async () => {
  await clearPeriodScopedRows();
  // `beforeAll`'s own fixtures, not cleared by `beforeEach` (every test needs them to stay put).
  await db.delete(dosenYearTable);
  await db.delete(dosenTable);
});

describe('createPenelitianAction', () => {
  it('creates a draft with only Judul and Ketua', async () => {
    const result = await createPenelitianAction({ intent: 'draft', judul: 'Riset Jaringan Saraf', ketuaDosenId: ownDosenId });

    expect(result).toMatchObject({ ok: true, data: { status: 'draft', rowVersion: 1 } });
    const [row] = await db.select().from(tridharmaTable);
    expect(row).toMatchObject({ prodiId, kind: 'penelitian', judul: 'Riset Jaringan Saraf', ownerDosenId: ownDosenId });

    const [ketua] = await db.select().from(tridharmaDosenTable).where(eq(tridharmaDosenTable.peran, 'ketua'));
    expect(ketua).toMatchObject({ dosenId: ownDosenId });
  });

  it('submits once every required field, funding and Link Bukti are present', async () => {
    const fileId = await uploadFile('bukti-penelitian.pdf');

    const result = await createPenelitianAction({
      intent: 'submit',
      judul: 'Riset Jaringan Saraf',
      ketuaDosenId: ownDosenId,
      jenisHibahId,
      sumberLingkup: 'N',
      durasiTahun: 2,
      pendanaan: { [tsYearId]: 50_000_000 },
      buktiFileIds: [fileId],
    });

    expect(result).toMatchObject({ ok: true, data: { status: 'submitted' } });
  });

  it("auto-verifies a Kaprodi's own submission (D-12)", async () => {
    getSessionUser.mockResolvedValue(actor('kaprodi-penelitian-cpa', ['kaprodi']));
    const fileId = await uploadFile('bukti-kaprodi.pdf');

    const result = await createPenelitianAction({
      intent: 'submit',
      judul: 'Riset Jaringan Saraf',
      ketuaDosenId: ownDosenId,
      jenisHibahId,
      sumberLingkup: 'N',
      durasiTahun: 2,
      pendanaan: { [tsYearId]: 50_000_000 },
      buktiFileIds: [fileId],
    });

    expect(result).toMatchObject({ ok: true, data: { status: 'verified' } });
  });

  it('refuses "Ajukan" without Link Bukti (V-02)', async () => {
    const result = await createPenelitianAction({
      intent: 'submit',
      judul: 'Riset Jaringan Saraf',
      ketuaDosenId: ownDosenId,
      jenisHibahId,
      sumberLingkup: 'N',
      durasiTahun: 2,
      pendanaan: { [tsYearId]: 50_000_000 },
    });

    expect(result).toMatchObject({ ok: false, code: 'VALIDATION_FAILED' });
    if (result.ok) return;
    expect(result.violations).toContainEqual(expect.objectContaining({ ruleId: 'V-02', severity: 'error' }));
  });

  it('refuses "Ajukan" with no year funded (V-17a)', async () => {
    const fileId = await uploadFile('bukti-nofund.pdf');

    const result = await createPenelitianAction({
      intent: 'submit',
      judul: 'Riset Jaringan Saraf',
      ketuaDosenId: ownDosenId,
      jenisHibahId,
      sumberLingkup: 'N',
      durasiTahun: 2,
      buktiFileIds: [fileId],
    });

    expect(result).toMatchObject({ ok: false, code: 'VALIDATION_FAILED' });
    if (result.ok) return;
    expect(result.violations).toContainEqual(expect.objectContaining({ ruleId: 'V-17a', severity: 'error' }));
  });

  it('refuses Anggota Dosen the same as Ketua, at the schema', async () => {
    const result = await createPenelitianAction({ intent: 'draft', judul: 'Riset Jaringan Saraf', ketuaDosenId: ownDosenId, anggotaDosenIds: [ownDosenId] });

    expect(result).toMatchObject({ ok: false, code: 'INVALID_INPUT' });
  });

  it('lets a DTPR create an entry for their own Dosen and for another (D-21 dropped per-owner limits)', async () => {
    getSessionUser.mockResolvedValue(actor('dtpr-penelitian-cpa', ['dtpr'], ownDosenId));

    const own = await createPenelitianAction({ intent: 'draft', judul: 'Riset Jaringan Saraf', ketuaDosenId: ownDosenId });
    expect(own).toMatchObject({ ok: true, data: { status: 'draft' } });

    const forOther = await createPenelitianAction({ intent: 'draft', judul: 'Riset Lain', ketuaDosenId: otherDosenId });
    expect(forOther).toMatchObject({ ok: true });
  });

  it('allows every signed-in role and refuses an absent session', async () => {
    getSessionUser.mockResolvedValue(actor('dosen-only-cpa', ['dosen']));
    expect(await createPenelitianAction({ intent: 'draft', judul: 'Riset Jaringan Saraf', ketuaDosenId: ownDosenId })).toMatchObject({ ok: true });

    getSessionUser.mockResolvedValue(null);
    expect(await createPenelitianAction({ intent: 'draft', judul: 'Riset Jaringan Saraf', ketuaDosenId: ownDosenId })).toMatchObject({ ok: false, code: 'UNAUTHENTICATED' });
  });

  it('refuses a locked period and a missing one', async () => {
    await db.update(lkpsPeriodTable).set({ status: 'locked', lockedAt: new Date() }).where(eq(lkpsPeriodTable.id, periodId));
    expect(await createPenelitianAction({ intent: 'draft', judul: 'Riset Jaringan Saraf', ketuaDosenId: ownDosenId })).toMatchObject({ ok: false, code: 'PERIOD_LOCKED' });

    await clearEntryTables();
    expect(await createPenelitianAction({ intent: 'draft', judul: 'Riset Jaringan Saraf', ketuaDosenId: ownDosenId })).toMatchObject({ ok: false, code: 'NO_ACTIVE_PERIOD' });
  });
});
