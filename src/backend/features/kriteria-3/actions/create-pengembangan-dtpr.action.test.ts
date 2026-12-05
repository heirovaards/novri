import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type { SessionUser } from '@shared/types/session-user.type';
import { getTestDb } from '../../../../../tests/helpers/get-test-db';
import { clearEntryTables } from '../../../../../tests/helpers/clear-entry-tables';
import { createTestUserRow } from '../../../../../tests/helpers/create-test-user-row';
import { seedOrganisation } from '../../../db/seed/seed-organisation';
import { seedAcademicYears } from '../../../db/seed/seed-academic-years';
import { seedReferenceLists } from '../../../db/seed/seed-reference-lists';
import { academicYearTable } from '../../../db/tables/academic-year.table';
import { dosenTable } from '../../../db/tables/dosen.table';
import { evidenceLinkTable } from '../../../db/tables/evidence-link.table';
import { fileTable } from '../../../db/tables/file.table';
import { lkpsPeriodTable } from '../../../db/tables/lkps-period.table';
import { pengembanganDtprTable } from '../../../db/tables/pengembangan-dtpr.table';
import { prodiTable } from '../../../db/tables/prodi.table';
import { refOptionTable } from '../../../db/tables/ref-option.table';

const { getSessionUser } = vi.hoisted(() => ({ getSessionUser: vi.fn() }));
vi.mock('../../../auth/get-session-user', () => ({ getSessionUser }));

const { createPengembanganDtprAction } = await import('./create-pengembangan-dtpr.action');

const db = getTestDb();
let prodiId: string;
let ts2Id: string;
let ts1Id: string;
let tsId: string;
let outsideRangeYearId: string;
let tugasBelajarId: string;
let sertifikasiId: string;
let ownDosenId: string;
let otherDosenId: string;

function actor(id: string, roles: SessionUser['roles'], dosenId: string | null = null): SessionUser {
  return { id, name: `User ${id}`, email: `${id}@test.local`, roles, prodiId, dosenId, mustChangePassword: false };
}

async function uploadFile(name: string): Promise<string> {
  const [file] = await db
    .insert(fileTable)
    .values({ prodiId, storageKey: `test/${name}`, originalName: name, mime: 'application/pdf', sizeBytes: 100, sha256: name, uploadedBy: 'kaprodi-pdtpr-c' })
    .returning({ id: fileTable.id });
  return file!.id;
}

async function clearPeriodScopedRows(): Promise<void> {
  await db.delete(evidenceLinkTable);
  await db.delete(fileTable);
  await db.delete(pengembanganDtprTable);
  await clearEntryTables();
}

beforeAll(async () => {
  await seedOrganisation(db);
  await seedAcademicYears(db);
  await seedReferenceLists(db);
  const [prodi] = await db.select({ id: prodiTable.id }).from(prodiTable).limit(1);
  prodiId = prodi!.id;

  const years = await db.select({ id: academicYearTable.id, startYear: academicYearTable.startYear }).from(academicYearTable);
  const byStartYear = new Map(years.map((year) => [year.startYear, year.id]));
  ts2Id = byStartYear.get(2022)!;
  ts1Id = byStartYear.get(2023)!;
  tsId = byStartYear.get(2024)!;
  outsideRangeYearId = byStartYear.get(2018)!;

  const options = await db.select({ id: refOptionTable.id, label: refOptionTable.label }).from(refOptionTable).where(eq(refOptionTable.type, 'jenis_pengembangan_dtpr'));
  tugasBelajarId = options.find((option) => option.label === 'Tugas Belajar')!.id;
  sertifikasiId = options.find((option) => option.label === 'Sertifikasi Kompetensi')!.id;

  await createTestUserRow({ id: 'kaprodi-pdtpr-c', email: 'kaprodi-pdtpr-c@test.local', name: 'Kaprodi PDTPR C' });
  await createTestUserRow({ id: 'adminsistem-pdtpr-c', email: 'adminsistem-pdtpr-c@test.local', name: 'Admin Sistem PDTPR C' });
  await createTestUserRow({ id: 'dtpr-own-pdtpr-c', email: 'dtpr-own-pdtpr-c@test.local', name: 'DTPR Own PDTPR C' });
});

beforeEach(async () => {
  await clearPeriodScopedRows();
  await db.delete(dosenTable);
  const [own] = await db.insert(dosenTable).values({ prodiId, nidn: '0401019050', nama: 'Dr. Own PDTPR' }).returning({ id: dosenTable.id });
  const [other] = await db.insert(dosenTable).values({ prodiId, nidn: '0401019051', nama: 'Dr. Other PDTPR' }).returning({ id: dosenTable.id });
  ownDosenId = own!.id;
  otherDosenId = other!.id;

  await db.insert(lkpsPeriodTable).values({ prodiId, tsYearId: tsId, status: 'open', createdBy: 'kaprodi-pdtpr-c' });

  getSessionUser.mockResolvedValue(actor('kaprodi-pdtpr-c', ['kaprodi']));
});

afterAll(async () => {
  await clearPeriodScopedRows();
  await db.delete(dosenTable);
});

describe('createPengembanganDtprAction', () => {
  it('creates a draft from Nama DTPR and Tahun Akademik alone', async () => {
    const result = await createPengembanganDtprAction({ intent: 'draft', dosenId: ownDosenId, academicYearId: ts1Id });

    expect(result).toMatchObject({ ok: true, data: { status: 'draft', rowVersion: 1 } });
    const [row] = await db.select().from(pengembanganDtprTable);
    expect(row).toMatchObject({ prodiId, dosenId: ownDosenId, academicYearId: ts1Id, jenisId: null, keterangan: null });
  });

  it('submits a complete row', async () => {
    const fileId = await uploadFile('bukti-pengembangan.pdf');
    const result = await createPengembanganDtprAction({
      intent: 'submit',
      dosenId: ownDosenId,
      academicYearId: ts1Id,
      jenisId: tugasBelajarId,
      keterangan: 'Tugas belajar S3',
      buktiFileIds: [fileId],
    });

    expect(result).toMatchObject({ ok: true, data: { status: 'verified' } });
  });

  it('refuses a submit missing Jenis Pengembangan DTPR, at the schema', async () => {
    const result = await createPengembanganDtprAction({ intent: 'submit', dosenId: ownDosenId, academicYearId: ts1Id });

    expect(result).toMatchObject({ ok: false, code: 'INVALID_INPUT' });
    if (result.ok) return;
    expect(result.fieldErrors?.jenisId).toBe('Wajib diisi.');
  });

  it('refuses a submit with Tahun Akademik outside TS-2..TS (V-18)', async () => {
    const result = await createPengembanganDtprAction({ intent: 'submit', dosenId: ownDosenId, academicYearId: outsideRangeYearId, jenisId: tugasBelajarId });

    expect(result).toMatchObject({ ok: false, code: 'VALIDATION_FAILED' });
    if (result.ok) return;
    expect(result.violations).toContainEqual({ ruleId: 'V-18', severity: 'error', field: 'academicYearId', message: 'Pilih satu tahun dalam periode.' });
  });

  it('warns (V-20) on a repeat Jenis for the same DTPR in a different year, then accepts with a note', async () => {
    const fileId1 = await uploadFile('bukti-v20-first.pdf');
    const first = await createPengembanganDtprAction({ intent: 'submit', dosenId: ownDosenId, academicYearId: ts2Id, jenisId: tugasBelajarId, buktiFileIds: [fileId1] });
    expect(first.ok).toBe(true);

    const fileId2 = await uploadFile('bukti-v20-second.pdf');
    const second = await createPengembanganDtprAction({ intent: 'submit', dosenId: ownDosenId, academicYearId: ts1Id, jenisId: tugasBelajarId, buktiFileIds: [fileId2] });
    expect(second).toMatchObject({ ok: false, code: 'WARNING_NOTE_REQUIRED' });

    const accepted = await createPengembanganDtprAction({
      intent: 'submit',
      dosenId: ownDosenId,
      academicYearId: ts1Id,
      jenisId: tugasBelajarId,
      buktiFileIds: [fileId2],
      warningNotes: { 'V-20': 'Sudah dikonfirmasi ke DTPR.' },
    });
    expect(accepted.ok).toBe(true);
  });

  it('allows a different Jenis for the same DTPR in the same year with no warning', async () => {
    await createPengembanganDtprAction({ intent: 'draft', dosenId: ownDosenId, academicYearId: ts1Id, jenisId: tugasBelajarId });

    const fileId = await uploadFile('bukti-second-jenis.pdf');
    const result = await createPengembanganDtprAction({ intent: 'submit', dosenId: ownDosenId, academicYearId: ts1Id, jenisId: sertifikasiId, buktiFileIds: [fileId] });
    expect(result.ok).toBe(true);
  });

  it('lets a DTPR create their own entry but refuses one owned by another Dosen', async () => {
    getSessionUser.mockResolvedValue(actor('dtpr-own-pdtpr-c', ['dtpr'], ownDosenId));

    const own = await createPengembanganDtprAction({ intent: 'draft', dosenId: ownDosenId, academicYearId: ts1Id });
    expect(own.ok).toBe(true);

    const other = await createPengembanganDtprAction({ intent: 'draft', dosenId: otherDosenId, academicYearId: ts1Id });
    expect(other).toMatchObject({ ok: false, code: 'FORBIDDEN' });
  });

  it('refuses a role with no entries.manage_own and an absent session', async () => {
    getSessionUser.mockResolvedValue(actor('adminsistem-pdtpr-c', ['admin_sistem']));
    expect(await createPengembanganDtprAction({ intent: 'draft', dosenId: ownDosenId, academicYearId: ts1Id })).toMatchObject({ ok: false, code: 'FORBIDDEN' });

    getSessionUser.mockResolvedValue(null);
    expect(await createPengembanganDtprAction({ intent: 'draft', dosenId: ownDosenId, academicYearId: ts1Id })).toMatchObject({ ok: false, code: 'UNAUTHENTICATED' });
  });

  it('refuses a locked period and a missing one', async () => {
    await db.update(lkpsPeriodTable).set({ status: 'locked', lockedAt: new Date() }).where(eq(lkpsPeriodTable.tsYearId, tsId));
    expect(await createPengembanganDtprAction({ intent: 'draft', dosenId: ownDosenId, academicYearId: ts1Id })).toMatchObject({ ok: false, code: 'PERIOD_LOCKED' });

    await clearEntryTables();
    expect(await createPengembanganDtprAction({ intent: 'draft', dosenId: ownDosenId, academicYearId: ts1Id })).toMatchObject({ ok: false, code: 'NO_ACTIVE_PERIOD' });
  });
});
