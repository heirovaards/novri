import { eq } from 'drizzle-orm';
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
import { mhsDataTable } from '../../../db/tables/mhs-data.table';
import { mhsKondisiTable } from '../../../db/tables/mhs-kondisi.table';
import { prodiTable } from '../../../db/tables/prodi.table';

const { getSessionUser } = vi.hoisted(() => ({ getSessionUser: vi.fn() }));
vi.mock('../../../auth/get-session-user', () => ({ getSessionUser }));

const { saveKondisiMahasiswaAction } = await import('./save-kondisi-mahasiswa.action');

const db = getTestDb();
let prodiId: string;
let tsYearId: string;
let ts1YearId: string;
let periodId: string;

function actor(id: string, roles: SessionUser['roles']): SessionUser {
  return { id, name: `User ${id}`, email: `${id}@test.local`, roles, prodiId, dosenId: null, mustChangePassword: false };
}

async function clearPeriodScopedRows(): Promise<void> {
  await db.delete(evidenceLinkTable);
  await db.delete(fileTable);
  await clearEntryTables();
}

beforeAll(async () => {
  await seedOrganisation(db);
  await seedAcademicYears(db);
  const [prodi] = await db.select({ id: prodiTable.id }).from(prodiTable).limit(1);
  prodiId = prodi!.id;
  // Not the earliest year: `assertPeriodOpen` needs TS-1, TS-2 and TS-3 behind the anchor (2025+).
  const [tsYear] = await db.select({ id: academicYearTable.id }).from(academicYearTable).where(eq(academicYearTable.startYear, 2025)).limit(1);
  tsYearId = tsYear!.id;
  const [ts1Year] = await db.select({ id: academicYearTable.id }).from(academicYearTable).where(eq(academicYearTable.startYear, 2024)).limit(1);
  ts1YearId = ts1Year!.id;
  await createTestUserRow({ id: 'kaprodi-kondisi-s', email: 'kaprodi-kondisi-s@test.local', name: 'Kaprodi Kondisi S' });
  await createTestUserRow({ id: 'adminprodi-kondisi-s', email: 'adminprodi-kondisi-s@test.local', name: 'Admin Prodi Kondisi S' });
  await createTestUserRow({ id: 'dtpr-kondisi-s', email: 'dtpr-kondisi-s@test.local', name: 'DTPR Kondisi S' });
});

beforeEach(async () => {
  await clearPeriodScopedRows();
  const [period] = await db.insert(lkpsPeriodTable).values({ prodiId, tsYearId, status: 'open', createdBy: 'kaprodi-kondisi-s' }).returning({ id: lkpsPeriodTable.id });
  periodId = period!.id;

  getSessionUser.mockResolvedValue(actor('adminprodi-kondisi-s', ['admin_prodi']));
});

afterAll(clearPeriodScopedRows);

describe('saveKondisiMahasiswaAction', () => {
  it('creates a draft from the cohort alone', async () => {
    const result = await saveKondisiMahasiswaAction({ intent: 'draft', cohortYearId: tsYearId });

    expect(result).toMatchObject({ ok: true, data: { status: 'draft', rowVersion: 1 } });
    const [row] = await db.select().from(mhsKondisiTable);
    expect(row).toMatchObject({ periodId, cohortYearId: tsYearId, aktifTs: null, lulusTs: null, doTs: null });
  });

  it('submits a complete row', async () => {
    const result = await saveKondisiMahasiswaAction({ intent: 'submit', cohortYearId: tsYearId, aktifTs: 40, lulusTs: 5, doTs: 2 });
    expect(result).toMatchObject({ ok: true, data: { status: 'submitted' } });
  });

  it('updates the cohort’s row in place when given its id and version', async () => {
    const created = await saveKondisiMahasiswaAction({ intent: 'draft', cohortYearId: tsYearId, aktifTs: 10 });
    expect(created.ok).toBe(true);
    if (!created.ok) return;

    const updated = await saveKondisiMahasiswaAction({ intent: 'draft', id: created.data.id, rowVersion: created.data.rowVersion, cohortYearId: tsYearId, aktifTs: 20 });

    expect(updated).toMatchObject({ ok: true, data: { id: created.data.id, rowVersion: 2 } });
    const rows = await db.select().from(mhsKondisiTable);
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ aktifTs: 20 });
  });

  it('answers CONFLICT rather than inserting a second row for the same cohort', async () => {
    await saveKondisiMahasiswaAction({ intent: 'draft', cohortYearId: tsYearId });

    const second = await saveKondisiMahasiswaAction({ intent: 'draft', cohortYearId: tsYearId });

    expect(second).toMatchObject({ ok: false, code: 'CONFLICT' });
    expect(await db.select().from(mhsKondisiTable)).toHaveLength(1);
  });

  it('allows two different cohorts to coexist in the same period', async () => {
    await saveKondisiMahasiswaAction({ intent: 'draft', cohortYearId: tsYearId });
    await saveKondisiMahasiswaAction({ intent: 'draft', cohortYearId: ts1YearId });

    expect(await db.select().from(mhsKondisiTable)).toHaveLength(2);
  });

  it('refuses a stale rowVersion', async () => {
    const created = await saveKondisiMahasiswaAction({ intent: 'draft', cohortYearId: tsYearId });
    if (!created.ok) throw new Error('fixture failed');

    expect(await saveKondisiMahasiswaAction({ intent: 'draft', id: created.data.id, rowVersion: 7, cohortYearId: tsYearId })).toMatchObject({ ok: false, code: 'CONFLICT' });
  });

  it('links the bukti evidence slot to the row it saves', async () => {
    const [file] = await db
      .insert(fileTable)
      .values({ prodiId, storageKey: 'test/kondisi-bukti.pdf', originalName: 'kondisi-bukti.pdf', mime: 'application/pdf', sizeBytes: 100, sha256: 'kondisi-bukti-sha', uploadedBy: 'adminprodi-kondisi-s' })
      .returning({ id: fileTable.id });

    const result = await saveKondisiMahasiswaAction({ intent: 'draft', cohortYearId: tsYearId, buktiFileIds: [file!.id] });
    expect(result.ok).toBe(true);
    if (!result.ok) return;

    const links = await db.select().from(evidenceLinkTable).where(eq(evidenceLinkTable.entityId, result.data.id));
    expect(links).toContainEqual(expect.objectContaining({ slot: 'bukti', fileId: file!.id }));
  });

  it('V-13: refuses aktif + lulus + do exceeding the cohort’s verified Mahasiswa Baru total from 2.A.1', async () => {
    await db.insert(mhsDataTable).values({
      prodiId,
      academicYearId: tsYearId,
      status: 'verified',
      baruRegDiterima: 30,
      baruRegAfirmasi: 0,
      baruRegKk: 0,
      baruRplDiterima: 0,
      baruRplAfirmasi: 0,
      baruRplKk: 0,
      createdBy: 'adminprodi-kondisi-s',
      updatedBy: 'adminprodi-kondisi-s',
    });

    const result = await saveKondisiMahasiswaAction({ intent: 'submit', cohortYearId: tsYearId, aktifTs: 25, lulusTs: 4, doTs: 2 });

    expect(result).toMatchObject({ ok: false, code: 'VALIDATION_FAILED' });
    if (result.ok) return;
    expect(result.violations).toContainEqual({ ruleId: 'V-13', severity: 'error', message: 'Jumlah aktif + lulus + DO (31) melebihi mahasiswa baru angkatan (30).' });
  });

  it('V-13 is skipped, not failed, when the cohort’s 2.A.1 has no verified row', async () => {
    const result = await saveKondisiMahasiswaAction({ intent: 'submit', cohortYearId: tsYearId, aktifTs: 9999, lulusTs: 9999, doTs: 9999 });
    expect(result).toMatchObject({ ok: true, data: { status: 'submitted' } });
  });

  it('refuses a DTPR (mhs_kondisi is owner Prodi) and an absent session', async () => {
    getSessionUser.mockResolvedValue(actor('dtpr-kondisi-s', ['dtpr']));
    expect(await saveKondisiMahasiswaAction({ intent: 'draft', cohortYearId: tsYearId })).toMatchObject({ ok: false, code: 'FORBIDDEN' });

    getSessionUser.mockResolvedValue(null);
    expect(await saveKondisiMahasiswaAction({ intent: 'draft', cohortYearId: tsYearId })).toMatchObject({ ok: false, code: 'UNAUTHENTICATED' });
  });

  it('refuses a locked period and a missing one', async () => {
    await db.update(lkpsPeriodTable).set({ status: 'locked', lockedAt: new Date() }).where(eq(lkpsPeriodTable.id, periodId));
    expect(await saveKondisiMahasiswaAction({ intent: 'draft', cohortYearId: tsYearId })).toMatchObject({ ok: false, code: 'PERIOD_LOCKED' });

    await clearEntryTables();
    expect(await saveKondisiMahasiswaAction({ intent: 'draft', cohortYearId: tsYearId })).toMatchObject({ ok: false, code: 'NO_ACTIVE_PERIOD' });
  });
});
