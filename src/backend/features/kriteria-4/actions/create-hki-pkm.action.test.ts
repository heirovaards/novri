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
import { refOptionTable } from '../../../db/tables/ref-option.table';
import { prodiTable } from '../../../db/tables/prodi.table';

const { getSessionUser } = vi.hoisted(() => ({ getSessionUser: vi.fn() }));
vi.mock('../../../auth/get-session-user', () => ({ getSessionUser }));

const { createHkiPkmAction } = await import('./create-hki-pkm.action');

const db = getTestDb();
let prodiId: string;
let tsYearId: string;
let ts1YearId: string;
let periodId: string;
let ownDosenId: string;
let otherDosenId: string;
let jenisHkiId: string;

function actor(id: string, roles: SessionUser['roles'], dosenId: string | null = null): SessionUser {
  return { id, name: `User ${id}`, email: `${id}@test.local`, roles, prodiId, dosenId, mustChangePassword: false };
}

async function uploadFile(name: string): Promise<string> {
  const [file] = await db
    .insert(fileTable)
    .values({ prodiId, storageKey: `test/${name}`, originalName: name, mime: 'application/pdf', sizeBytes: 100, sha256: name, uploadedBy: 'kaprodi-hki-pkm-c' })
    .returning({ id: fileTable.id });
  return file!.id;
}

async function clearPeriodScopedRows(): Promise<void> {
  await db.delete(evidenceLinkTable);
  await db.delete(fileTable);
  await db.delete(hkiTable);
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
  const [ts1] = await db.select({ id: academicYearTable.id }).from(academicYearTable).where(eq(academicYearTable.startYear, 2024)).limit(1);
  ts1YearId = ts1!.id;

  const [jenis] = await db.select({ id: refOptionTable.id }).from(refOptionTable).where(eq(refOptionTable.type, 'jenis_hki')).orderBy(refOptionTable.sort).limit(1);
  jenisHkiId = jenis!.id;

  await createTestUserRow({ id: 'kaprodi-hki-pkm-c', email: 'kaprodi-hki-pkm-c@test.local', name: 'Kaprodi Hki PkM C' });
  await createTestUserRow({ id: 'adminprodi-hki-pkm-c', email: 'adminprodi-hki-pkm-c@test.local', name: 'Admin Prodi Hki PkM C' });
  await createTestUserRow({ id: 'dtpr-hki-pkm-c', email: 'dtpr-hki-pkm-c@test.local', name: 'DTPR Hki PkM C' });
  await createTestUserRow({ id: 'dosen-only-hki-pkm-c', email: 'dosen-only-hki-pkm-c@test.local', name: 'Test dosen-only-hki-pkm-c' });

  const [own] = await db.insert(dosenTable).values({ prodiId, nidn: '0401019090', nama: 'Dr. Own Hki PkM' }).returning({ id: dosenTable.id });
  const [other] = await db.insert(dosenTable).values({ prodiId, nidn: '0401019091', nama: 'Dr. Other Hki PkM' }).returning({ id: dosenTable.id });
  ownDosenId = own!.id;
  otherDosenId = other!.id;
});

beforeEach(async () => {
  await clearPeriodScopedRows();
  const [period] = await db
    .insert(lkpsPeriodTable)
    .values({ prodiId, tsYearId, status: 'open', createdBy: 'kaprodi-hki-pkm-c' })
    .returning({ id: lkpsPeriodTable.id });
  periodId = period!.id;

  getSessionUser.mockResolvedValue(actor('adminprodi-hki-pkm-c', ['admin_prodi']));
});

afterAll(async () => {
  await clearPeriodScopedRows();
  await db.delete(dosenTable);
});

describe('createHkiPkmAction', () => {
  it('creates a draft with only Judul, Nama DTPR and Tahun Perolehan, kind fixed to pkm', async () => {
    const result = await createHkiPkmAction({ intent: 'draft', judul: 'Paten Mesin Kompos', dosenId: ownDosenId, academicYearId: ts1YearId });

    expect(result).toMatchObject({ ok: true, data: { status: 'draft', rowVersion: 1 } });
    const [row] = await db.select().from(hkiTable);
    expect(row).toMatchObject({ prodiId, kind: 'pkm', judul: 'Paten Mesin Kompos', dosenId: ownDosenId, academicYearId: ts1YearId, ownerDosenId: ownDosenId });
  });

  it('submits once Jenis HKI and Link Bukti are present', async () => {
    const fileId = await uploadFile('bukti-hki-pkm.pdf');

    const result = await createHkiPkmAction({
      intent: 'submit',
      judul: 'Paten Mesin Kompos',
      dosenId: ownDosenId,
      academicYearId: ts1YearId,
      jenisId: jenisHkiId,
      buktiFileIds: [fileId],
    });

    expect(result).toMatchObject({ ok: true, data: { status: 'submitted' } });
  });

  it("auto-verifies a Kaprodi's own submission (D-12)", async () => {
    getSessionUser.mockResolvedValue(actor('kaprodi-hki-pkm-c', ['kaprodi']));
    const fileId = await uploadFile('bukti-kaprodi-hki-pkm.pdf');

    const result = await createHkiPkmAction({
      intent: 'submit',
      judul: 'Paten Mesin Kompos',
      dosenId: ownDosenId,
      academicYearId: ts1YearId,
      jenisId: jenisHkiId,
      buktiFileIds: [fileId],
    });

    expect(result).toMatchObject({ ok: true, data: { status: 'verified' } });
  });

  it('refuses "Ajukan" without Link Bukti (V-02)', async () => {
    const result = await createHkiPkmAction({ intent: 'submit', judul: 'Paten Mesin Kompos', dosenId: ownDosenId, academicYearId: ts1YearId, jenisId: jenisHkiId });

    expect(result).toMatchObject({ ok: false, code: 'VALIDATION_FAILED' });
    if (result.ok) return;
    expect(result.violations).toContainEqual(expect.objectContaining({ ruleId: 'V-02', severity: 'error' }));
  });

  it('refuses "Ajukan" without Jenis HKI, at the schema', async () => {
    const fileId = await uploadFile('bukti-nojenis-pkm.pdf');
    const result = await createHkiPkmAction({ intent: 'submit', judul: 'Paten Mesin Kompos', dosenId: ownDosenId, academicYearId: ts1YearId, buktiFileIds: [fileId] });

    expect(result).toMatchObject({ ok: false, code: 'INVALID_INPUT' });
  });

  it('lets a DTPR create an entry for their own Dosen and for another (D-21 dropped per-owner limits)', async () => {
    getSessionUser.mockResolvedValue(actor('dtpr-hki-pkm-c', ['dtpr'], ownDosenId));

    const own = await createHkiPkmAction({ intent: 'draft', judul: 'Paten Mesin Kompos', dosenId: ownDosenId, academicYearId: ts1YearId });
    expect(own).toMatchObject({ ok: true, data: { status: 'draft' } });

    const forOther = await createHkiPkmAction({ intent: 'draft', judul: 'Paten Lain', dosenId: otherDosenId, academicYearId: ts1YearId });
    expect(forOther).toMatchObject({ ok: true });
  });

  it('never writes a Tabel 3.C.3 row: `kind` is fixed to "pkm" regardless of input', async () => {
    await createHkiPkmAction({ intent: 'draft', judul: 'Paten Mesin Kompos', dosenId: ownDosenId, academicYearId: ts1YearId, kind: 'penelitian' });

    const [row] = await db.select().from(hkiTable);
    expect(row?.kind).toBe('pkm');
  });

  it('allows every signed-in role and refuses an absent session', async () => {
    getSessionUser.mockResolvedValue(actor('dosen-only-hki-pkm-c', ['dosen']));
    expect(await createHkiPkmAction({ intent: 'draft', judul: 'Paten Mesin Kompos', dosenId: ownDosenId, academicYearId: ts1YearId })).toMatchObject({ ok: true });

    getSessionUser.mockResolvedValue(null);
    expect(await createHkiPkmAction({ intent: 'draft', judul: 'Paten Mesin Kompos', dosenId: ownDosenId, academicYearId: ts1YearId })).toMatchObject({ ok: false, code: 'UNAUTHENTICATED' });
  });

  it('refuses a locked period and a missing one', async () => {
    await db.update(lkpsPeriodTable).set({ status: 'locked', lockedAt: new Date() }).where(eq(lkpsPeriodTable.id, periodId));
    expect(await createHkiPkmAction({ intent: 'draft', judul: 'Paten Mesin Kompos', dosenId: ownDosenId, academicYearId: ts1YearId })).toMatchObject({ ok: false, code: 'PERIOD_LOCKED' });

    await clearEntryTables();
    expect(await createHkiPkmAction({ intent: 'draft', judul: 'Paten Mesin Kompos', dosenId: ownDosenId, academicYearId: ts1YearId })).toMatchObject({ ok: false, code: 'NO_ACTIVE_PERIOD' });
  });
});
