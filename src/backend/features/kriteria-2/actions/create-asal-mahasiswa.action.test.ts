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
import { fileTable } from '../../../db/tables/file.table';
import { lkpsPeriodTable } from '../../../db/tables/lkps-period.table';
import { mhsAsalTable } from '../../../db/tables/mhs-asal.table';
import { mhsAsalTahunTable } from '../../../db/tables/mhs-asal-tahun.table';
import { prodiTable } from '../../../db/tables/prodi.table';

const { getSessionUser } = vi.hoisted(() => ({ getSessionUser: vi.fn() }));
vi.mock('../../../auth/get-session-user', () => ({ getSessionUser }));

const { createAsalMahasiswaAction } = await import('./create-asal-mahasiswa.action');

const db = getTestDb();
let prodiId: string;
let tsYearId: string;
let ts1YearId: string;
let ts2YearId: string;
let periodId: string;

function actor(id: string, roles: SessionUser['roles']): SessionUser {
  return { id, name: `User ${id}`, email: `${id}@test.local`, roles, prodiId, dosenId: null, mustChangePassword: false };
}

async function uploadFile(name: string): Promise<string> {
  const [file] = await db
    .insert(fileTable)
    .values({ prodiId, storageKey: `test/${name}`, originalName: name, mime: 'application/pdf', sizeBytes: 100, sha256: name, uploadedBy: 'kaprodi-asal-csa' })
    .returning({ id: fileTable.id });
  return file!.id;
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
  const [ts1] = await db.select({ id: academicYearTable.id }).from(academicYearTable).where(eq(academicYearTable.startYear, 2024)).limit(1);
  const [ts2] = await db.select({ id: academicYearTable.id }).from(academicYearTable).where(eq(academicYearTable.startYear, 2023)).limit(1);
  tsYearId = ts!.id;
  ts1YearId = ts1!.id;
  ts2YearId = ts2!.id;

  await createTestUserRow({ id: 'kaprodi-asal-csa', email: 'kaprodi-asal-csa@test.local', name: 'Kaprodi Asal CSA' });
  await createTestUserRow({ id: 'adminprodi-asal-csa', email: 'adminprodi-asal-csa@test.local', name: 'Admin Prodi Asal CSA' });
  await createTestUserRow({ id: 'dtpr-asal-csa', email: 'dtpr-asal-csa@test.local', name: 'DTPR Asal CSA' });
});

beforeEach(async () => {
  await clearPeriodScopedRows();
  const [period] = await db
    .insert(lkpsPeriodTable)
    .values({ prodiId, tsYearId, status: 'open', createdBy: 'kaprodi-asal-csa' })
    .returning({ id: lkpsPeriodTable.id });
  periodId = period!.id;

  getSessionUser.mockResolvedValue(actor('adminprodi-asal-csa', ['admin_prodi']));
});

afterAll(clearPeriodScopedRows);

describe('createAsalMahasiswaAction', () => {
  it('creates a draft identified by its category alone', async () => {
    const result = await createAsalMahasiswaAction({ intent: 'draft', kategori: 'kota_sama' });

    expect(result).toMatchObject({ ok: true, data: { status: 'draft', rowVersion: 1 } });
    const [row] = await db.select().from(mhsAsalTable);
    expect(row).toMatchObject({ prodiId, kategori: 'kota_sama', rincian: null });
  });

  it('creates a draft with a Rincian under the same category', async () => {
    const result = await createAsalMahasiswaAction({ intent: 'draft', kategori: 'kota_lain', rincian: 'Bandung' });

    expect(result).toMatchObject({ ok: true, data: { status: 'draft' } });
    const [row] = await db.select().from(mhsAsalTable);
    expect(row).toMatchObject({ kategori: 'kota_lain', rincian: 'Bandung' });
  });

  it('submits once the three years and Link Bukti are present, writing the mhs_asal_tahun rows', async () => {
    const fileId = await uploadFile('bukti-asal.pdf');

    const result = await createAsalMahasiswaAction({
      intent: 'submit',
      kategori: 'provinsi_lain',
      years: { [ts2YearId]: 3, [ts1YearId]: 0, [tsYearId]: 5 },
      buktiFileIds: [fileId],
    });

    expect(result).toMatchObject({ ok: true, data: { status: 'submitted' } });
    if (!result.ok) return;
    const years = await db.select().from(mhsAsalTahunTable).where(eq(mhsAsalTahunTable.mhsAsalId, result.data.id));
    expect(years).toHaveLength(3);
    expect(years.find((year) => year.academicYearId === tsYearId)?.jumlah).toBe(5);
  });

  it('auto-verifies a Kaprodi’s own submission (D-12)', async () => {
    getSessionUser.mockResolvedValue(actor('kaprodi-asal-csa', ['kaprodi']));
    const fileId = await uploadFile('bukti-kaprodi.pdf');

    const result = await createAsalMahasiswaAction({
      intent: 'submit',
      kategori: 'afirmasi',
      years: { [ts2YearId]: 0, [ts1YearId]: 0, [tsYearId]: 0 },
      buktiFileIds: [fileId],
    });

    expect(result).toMatchObject({ ok: true, data: { status: 'verified' } });
  });

  it('refuses "Ajukan" without Link Bukti (V-02)', async () => {
    const result = await createAsalMahasiswaAction({
      intent: 'submit',
      kategori: 'negara_lain',
      years: { [ts2YearId]: 0, [ts1YearId]: 0, [tsYearId]: 0 },
    });

    expect(result).toMatchObject({ ok: false, code: 'VALIDATION_FAILED' });
    if (result.ok) return;
    expect(result.violations).toContainEqual({ ruleId: 'V-02', severity: 'error', field: 'bukti', message: 'Link Bukti wajib diunggah sebelum diajukan.' });
  });

  it('refuses "Ajukan" with a year left blank, at the schema', async () => {
    const result = await createAsalMahasiswaAction({
      intent: 'submit',
      kategori: 'negara_lain',
      years: { [ts2YearId]: null, [ts1YearId]: 0, [tsYearId]: 0 },
      buktiFileIds: [await uploadFile('bukti.pdf')],
    });

    expect(result).toMatchObject({ ok: false, code: 'INVALID_INPUT' });
  });

  it('refuses a second row with no Rincian under the same category (V-22)', async () => {
    await createAsalMahasiswaAction({ intent: 'draft', kategori: 'kota_sama' });

    const second = await createAsalMahasiswaAction({ intent: 'draft', kategori: 'kota_sama' });

    expect(second).toMatchObject({ ok: false, code: 'VALIDATION_FAILED' });
    if (second.ok) return;
    expect(second.violations).toContainEqual({ ruleId: 'V-22', severity: 'error', field: 'rincian', message: 'Rincian asal ini sudah ada di tabel ini.' });
  });

  it('allows two rows under the same category when their Rincian differ, but refuses a repeat', async () => {
    await createAsalMahasiswaAction({ intent: 'draft', kategori: 'kota_lain', rincian: 'Bandung' });
    expect(await createAsalMahasiswaAction({ intent: 'draft', kategori: 'kota_lain', rincian: 'Surabaya' })).toMatchObject({ ok: true });

    const repeat = await createAsalMahasiswaAction({ intent: 'draft', kategori: 'kota_lain', rincian: 'bandung' });
    expect(repeat).toMatchObject({ ok: false, code: 'VALIDATION_FAILED' });
  });

  it('refuses a DTPR and an absent session', async () => {
    getSessionUser.mockResolvedValue(actor('dtpr-asal-csa', ['dtpr']));
    expect(await createAsalMahasiswaAction({ intent: 'draft', kategori: 'kota_sama' })).toMatchObject({ ok: false, code: 'FORBIDDEN' });

    getSessionUser.mockResolvedValue(null);
    expect(await createAsalMahasiswaAction({ intent: 'draft', kategori: 'kota_sama' })).toMatchObject({ ok: false, code: 'UNAUTHENTICATED' });
  });

  it('refuses a locked period and a missing one', async () => {
    await db.update(lkpsPeriodTable).set({ status: 'locked', lockedAt: new Date() }).where(eq(lkpsPeriodTable.id, periodId));
    expect(await createAsalMahasiswaAction({ intent: 'draft', kategori: 'kota_sama' })).toMatchObject({ ok: false, code: 'PERIOD_LOCKED' });

    await clearEntryTables();
    expect(await createAsalMahasiswaAction({ intent: 'draft', kategori: 'kota_sama' })).toMatchObject({ ok: false, code: 'NO_ACTIVE_PERIOD' });
  });
});
