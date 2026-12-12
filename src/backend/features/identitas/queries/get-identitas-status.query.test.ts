import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type { SessionUser } from '@shared/types/session-user.type';
import type { PeriodAttachmentKind } from '@shared/constants/period-attachment-kinds';
import { getTestDb } from '../../../../../tests/helpers/get-test-db';
import { clearEntryTables } from '../../../../../tests/helpers/clear-entry-tables';
import { createTestUserRow } from '../../../../../tests/helpers/create-test-user-row';
import { seedOrganisation } from '../../../db/seed/seed-organisation';
import { seedAcademicYears } from '../../../db/seed/seed-academic-years';
import { seedReferenceLists } from '../../../db/seed/seed-reference-lists';
import { academicYearTable } from '../../../db/tables/academic-year.table';
import { fileTable } from '../../../db/tables/file.table';
import { identitasPengusulTable } from '../../../db/tables/identitas-pengusul.table';
import { lkpsPeriodTable } from '../../../db/tables/lkps-period.table';
import { periodAttachmentTable } from '../../../db/tables/period-attachment.table';
import { prodiTable } from '../../../db/tables/prodi.table';
import { refOptionTable } from '../../../db/tables/ref-option.table';
import { timPenyusunTable } from '../../../db/tables/tim-penyusun.table';
import { uppsProgramTable } from '../../../db/tables/upps-program.table';

const { getSessionUser } = vi.hoisted(() => ({ getSessionUser: vi.fn() }));
vi.mock('../../../auth/get-session-user', () => ({ getSessionUser }));

const { getIdentitasStatusQuery } = await import('./get-identitas-status.query');

const db = getTestDb();
let prodiId: string;
let tsYearId: string;
let periodId: string;
let peringkatId: string;

function actor(id: string, roles: SessionUser['roles']): SessionUser {
  return { id, name: `User ${id}`, email: `${id}@test.local`, roles, prodiId, dosenId: null, mustChangePassword: false };
}

const skKinds: PeriodAttachmentKind[] = ['sk_pendirian', 'sk_pembukaan', 'sk_akreditasi'];

async function attachAllSk(): Promise<void> {
  for (const kind of skKinds) {
    const [file] = await db
      .insert(fileTable)
      .values({ prodiId, storageKey: `sts/${kind}.pdf`, originalName: `${kind}.pdf`, mime: 'application/pdf', sizeBytes: 1024, sha256: `sha-sts-${kind}`, uploadedBy: 'kaprodi-idp-sts' })
      .returning({ id: fileTable.id });
    await db.insert(periodAttachmentTable).values({ periodId, kind, fileId: file!.id, createdBy: 'kaprodi-idp-sts' });
  }
}

async function insertPengusul(status: 'draft' | 'submitted' | 'verified' | 'returned'): Promise<void> {
  await db.insert(identitasPengusulTable).values({
    prodiId,
    periodId,
    status,
    perguruanTinggi: 'Universitas Katolik Indonesia Atma Jaya',
    upps: 'Fakultas Biosains, Teknologi, dan Inovasi',
    jenisProgram: 'Sarjana',
    namaPs: 'Sistem Informasi',
    alamat: '[Alamat PS]',
    telepon: '[Nomor Telepon]',
    email: 'si@lkps.local',
    website: 'https://lkps.local',
    skPtNomor: '[Nomor SK Pendirian PT]',
    skPtTanggal: '1960-06-01',
    skPtPejabat: '[Pejabat]',
    skPsNomor: '[Nomor SK Pembukaan PS]',
    skPsTanggal: '2019-07-01',
    skPsPejabat: '[Pejabat]',
    tahunPertama: 2019,
    peringkatId,
    skAkreditasiNomor: '[Nomor SK BAN-PT]',
  });
}

async function insertProgram(status: 'draft' | 'submitted' | 'verified'): Promise<void> {
  await db.insert(uppsProgramTable).values({
    prodiId,
    periodId,
    status,
    jenisProgram: 'Sarjana',
    namaPs: 'Teknik Informatika',
    peringkatId,
    skNomor: '[Nomor SK]',
    skTanggal: '2020-01-10',
    tanggalKadaluarsa: '2025-01-10',
    jumlahMahasiswaTs: 180,
  });
}

async function insertMember(status: 'draft' | 'submitted' | 'verified'): Promise<void> {
  await db.insert(timPenyusunTable).values({
    prodiId,
    periodId,
    status,
    nama: '[Nama Dosen 1]',
    nidn: '0401019040',
    jabatan: 'Ketua Tim',
    tanggalPengisian: '2026-02-01',
  });
}

async function clearPeriodScopedRows(): Promise<void> {
  await db.delete(identitasPengusulTable);
  await db.delete(uppsProgramTable);
  await db.delete(timPenyusunTable);
  await db.delete(periodAttachmentTable);
  await db.delete(fileTable);
  await clearEntryTables();
}

beforeAll(async () => {
  await seedOrganisation(db);
  await seedAcademicYears(db);
  await seedReferenceLists(db);
  const [prodi] = await db.select({ id: prodiTable.id }).from(prodiTable).limit(1);
  prodiId = prodi!.id;
  const years = await db.select({ id: academicYearTable.id }).from(academicYearTable).orderBy(academicYearTable.label).limit(5);
  tsYearId = years[4]!.id;
  const [peringkat] = await db.select({ id: refOptionTable.id }).from(refOptionTable).where(eq(refOptionTable.type, 'peringkat_akreditasi')).limit(1);
  peringkatId = peringkat!.id;
  await createTestUserRow({ id: 'kaprodi-idp-sts', email: 'kaprodi-idp-sts@test.local', name: 'Kaprodi IDP STS' });
  await createTestUserRow({ id: 'dosen-idp-sts', email: 'dosen-idp-sts@test.local', name: 'Dosen IDP STS' });
});

beforeEach(async () => {
  await clearPeriodScopedRows();
  const [period] = await db
    .insert(lkpsPeriodTable)
    .values({ prodiId, tsYearId, status: 'open', createdBy: 'kaprodi-idp-sts' })
    .returning({ id: lkpsPeriodTable.id });
  periodId = period!.id;

  getSessionUser.mockResolvedValue(actor('kaprodi-idp-sts', ['kaprodi']));
});

afterAll(clearPeriodScopedRows);

describe('getIdentitasStatusQuery', () => {
  it('returns null when the prodi has no period at all', async () => {
    await clearEntryTables();

    expect(await getIdentitasStatusQuery()).toBeNull();
  });

  it('reads "Belum mulai" while all three parts are empty', async () => {
    const status = await getIdentitasStatusQuery();

    expect(status?.overall).toBe('not_started');
    expect(status?.parts).toEqual([
      { key: 'pengusul', label: 'Identitas Pengusul', entityType: 'identitas_pengusul', status: 'not_started', entryCount: 0 },
      { key: 'daftar_ps', label: 'Daftar Program Studi di UPPS', entityType: 'upps_program', status: 'not_started', entryCount: 0 },
      { key: 'tim_penyusun', label: 'Identitas Tim Penyusun', entityType: 'tim_penyusun', status: 'not_started', entryCount: 0 },
    ]);
  });

  it('reads "Belum lengkap" while one part holds a draft and the others are empty', async () => {
    await insertMember('draft');

    const status = await getIdentitasStatusQuery();

    expect(status?.overall).toBe('incomplete');
    expect(status?.parts.map((part) => part.status)).toEqual(['not_started', 'not_started', 'incomplete']);
    expect(status?.parts[2]?.entryCount).toBe(1);
  });

  it('keeps Identitas Pengusul incomplete while an SK attachment is missing, even when verified', async () => {
    await insertPengusul('verified');
    await insertProgram('verified');
    await insertMember('verified');

    const status = await getIdentitasStatusQuery();

    expect(status?.parts[0]?.status).toBe('incomplete');
    expect(status?.overall).toBe('incomplete');
  });

  it('reads "Lengkap" once every part is verified and the three SK files are attached', async () => {
    await attachAllSk();
    await insertPengusul('verified');
    await insertProgram('verified');
    await insertMember('verified');

    const status = await getIdentitasStatusQuery();

    expect(status?.parts.map((part) => part.status)).toEqual(['complete', 'complete', 'complete']);
    expect(status?.overall).toBe('complete');
  });

  it('reads "Menunggu verifikasi" when every part is submitted or verified and none is unfinished', async () => {
    await attachAllSk();
    await insertPengusul('submitted');
    await insertProgram('verified');
    await insertMember('submitted');

    const status = await getIdentitasStatusQuery();

    expect(status?.parts.map((part) => part.status)).toEqual(['awaiting_verification', 'complete', 'awaiting_verification']);
    expect(status?.overall).toBe('awaiting_verification');
  });

  it('treats a returned entry as unfinished', async () => {
    await attachAllSk();
    await insertPengusul('returned');

    const status = await getIdentitasStatusQuery();

    expect(status?.parts[0]?.status).toBe('incomplete');
  });

  it('answers for a locked period too, since its screens stay readable', async () => {
    await db.update(lkpsPeriodTable).set({ status: 'locked', lockedAt: new Date() }).where(eq(lkpsPeriodTable.id, periodId));

    expect(await getIdentitasStatusQuery()).toMatchObject({ overall: 'not_started' });
  });

  it('allows every signed-in role and turns an unauthenticated reader away', async () => {
    getSessionUser.mockResolvedValue(actor('dosen-idp-sts', ['dosen']));

    await expect(getIdentitasStatusQuery()).resolves.toBeDefined();

    getSessionUser.mockResolvedValue(null);
    await expect(getIdentitasStatusQuery()).rejects.toThrow();
  });
});
