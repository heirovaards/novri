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

const { createFleksibilitasPembelajaranAction } = await import('./create-fleksibilitas-pembelajaran.action');

const db = getTestDb();
let prodiId: string;
let tsYearId: string;
let ts1YearId: string;
let ts2YearId: string;
let periodId: string;
let bentukId: string;

function actor(id: string, roles: SessionUser['roles']): SessionUser {
  return { id, name: `User ${id}`, email: `${id}@test.local`, roles, prodiId, dosenId: null, mustChangePassword: false };
}

async function uploadFile(name: string): Promise<string> {
  const [file] = await db
    .insert(fileTable)
    .values({ prodiId, storageKey: `test/${name}`, originalName: name, mime: 'application/pdf', sizeBytes: 100, sha256: name, uploadedBy: 'kaprodi-flx-csa' })
    .returning({ id: fileTable.id });
  return file!.id;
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
  const [ts1] = await db.select({ id: academicYearTable.id }).from(academicYearTable).where(eq(academicYearTable.startYear, 2024)).limit(1);
  const [ts2] = await db.select({ id: academicYearTable.id }).from(academicYearTable).where(eq(academicYearTable.startYear, 2023)).limit(1);
  tsYearId = ts!.id;
  ts1YearId = ts1!.id;
  ts2YearId = ts2!.id;

  const [bentuk] = await db.select({ id: refOptionTable.id }).from(refOptionTable).where(eq(refOptionTable.type, 'bentuk_pembelajaran')).limit(1);
  bentukId = bentuk!.id;

  await createTestUserRow({ id: 'kaprodi-flx-csa', email: 'kaprodi-flx-csa@test.local', name: 'Kaprodi Fleksibilitas CSA' });
  await createTestUserRow({ id: 'adminprodi-flx-csa', email: 'adminprodi-flx-csa@test.local', name: 'Admin Prodi Fleksibilitas CSA' });
  await createTestUserRow({ id: 'dtpr-flx-csa', email: 'dtpr-flx-csa@test.local', name: 'DTPR Fleksibilitas CSA' });
});

beforeEach(async () => {
  await clearPeriodScopedRows();
  const [period] = await db
    .insert(lkpsPeriodTable)
    .values({ prodiId, tsYearId, status: 'open', createdBy: 'kaprodi-flx-csa' })
    .returning({ id: lkpsPeriodTable.id });
  periodId = period!.id;

  getSessionUser.mockResolvedValue(actor('adminprodi-flx-csa', ['admin_prodi']));
});

afterAll(clearPeriodScopedRows);

describe('createFleksibilitasPembelajaranAction', () => {
  it('creates a draft identified by a reference option alone', async () => {
    const result = await createFleksibilitasPembelajaranAction({ intent: 'draft', bentukId });

    expect(result).toMatchObject({ ok: true, data: { status: 'draft', rowVersion: 1 } });
    const [row] = await db.select().from(fleksibilitasTable);
    expect(row).toMatchObject({ prodiId, bentukId, labelCustom: null });
  });

  it('creates a draft identified by "Lainnya" free text alone', async () => {
    const result = await createFleksibilitasPembelajaranAction({ intent: 'draft', labelCustom: 'Kelas Daring' });

    expect(result).toMatchObject({ ok: true, data: { status: 'draft' } });
    const [row] = await db.select().from(fleksibilitasTable);
    expect(row).toMatchObject({ bentukId: null, labelCustom: 'Kelas Daring' });
  });

  it('submits once the three years and Link Bukti are present, writing the fleksibilitas_tahun rows', async () => {
    const fileId = await uploadFile('bukti-fleksibilitas.pdf');

    const result = await createFleksibilitasPembelajaranAction({
      intent: 'submit',
      bentukId,
      years: { [ts2YearId]: 10, [ts1YearId]: 0, [tsYearId]: 20 },
      buktiFileIds: [fileId],
    });

    expect(result).toMatchObject({ ok: true, data: { status: 'submitted' } });
    if (!result.ok) return;
    const years = await db.select().from(fleksibilitasTahunTable).where(eq(fleksibilitasTahunTable.fleksibilitasId, result.data.id));
    expect(years).toHaveLength(3);
    expect(years.find((year) => year.academicYearId === tsYearId)?.jumlah).toBe(20);
  });

  it('submits via "Lainnya" alone (confirms the entity-registry requiredOnSubmit fix)', async () => {
    const fileId = await uploadFile('bukti-lainnya.pdf');

    const result = await createFleksibilitasPembelajaranAction({
      intent: 'submit',
      labelCustom: 'Kelas Daring',
      years: { [ts2YearId]: 0, [ts1YearId]: 0, [tsYearId]: 0 },
      buktiFileIds: [fileId],
    });

    expect(result).toMatchObject({ ok: true, data: { status: 'submitted' } });
  });

  it('auto-verifies a Kaprodi’s own submission (D-12)', async () => {
    getSessionUser.mockResolvedValue(actor('kaprodi-flx-csa', ['kaprodi']));
    const fileId = await uploadFile('bukti-kaprodi.pdf');

    const result = await createFleksibilitasPembelajaranAction({
      intent: 'submit',
      bentukId,
      years: { [ts2YearId]: 0, [ts1YearId]: 0, [tsYearId]: 0 },
      buktiFileIds: [fileId],
    });

    expect(result).toMatchObject({ ok: true, data: { status: 'verified' } });
  });

  it('refuses "Ajukan" without Link Bukti (V-02)', async () => {
    const result = await createFleksibilitasPembelajaranAction({
      intent: 'submit',
      bentukId,
      years: { [ts2YearId]: 0, [ts1YearId]: 0, [tsYearId]: 0 },
    });

    expect(result).toMatchObject({ ok: false, code: 'VALIDATION_FAILED' });
    if (result.ok) return;
    expect(result.violations).toContainEqual({ ruleId: 'V-02', severity: 'error', field: 'bukti', message: 'Link Bukti wajib diunggah sebelum diajukan.' });
  });

  it('refuses "Ajukan" with a year left blank, at the schema', async () => {
    const result = await createFleksibilitasPembelajaranAction({
      intent: 'submit',
      bentukId,
      years: { [ts2YearId]: null, [ts1YearId]: 0, [tsYearId]: 0 },
      buktiFileIds: [await uploadFile('bukti.pdf')],
    });

    expect(result).toMatchObject({ ok: false, code: 'INVALID_INPUT' });
  });

  it('refuses a second row for the same reference option (V-22)', async () => {
    await createFleksibilitasPembelajaranAction({ intent: 'draft', bentukId });

    const second = await createFleksibilitasPembelajaranAction({ intent: 'draft', bentukId });

    expect(second).toMatchObject({ ok: false, code: 'VALIDATION_FAILED' });
    if (second.ok) return;
    expect(second.violations).toContainEqual({ ruleId: 'V-22', severity: 'error', field: 'bentukId', message: 'Bentuk pembelajaran ini sudah ada di tabel ini.' });
  });

  it('refuses a DTPR and an absent session', async () => {
    getSessionUser.mockResolvedValue(actor('dtpr-flx-csa', ['dtpr']));
    expect(await createFleksibilitasPembelajaranAction({ intent: 'draft', bentukId })).toMatchObject({ ok: false, code: 'FORBIDDEN' });

    getSessionUser.mockResolvedValue(null);
    expect(await createFleksibilitasPembelajaranAction({ intent: 'draft', bentukId })).toMatchObject({ ok: false, code: 'UNAUTHENTICATED' });
  });

  it('refuses a locked period and a missing one', async () => {
    await db.update(lkpsPeriodTable).set({ status: 'locked', lockedAt: new Date() }).where(eq(lkpsPeriodTable.id, periodId));
    expect(await createFleksibilitasPembelajaranAction({ intent: 'draft', bentukId })).toMatchObject({ ok: false, code: 'PERIOD_LOCKED' });

    await clearEntryTables();
    expect(await createFleksibilitasPembelajaranAction({ intent: 'draft', bentukId })).toMatchObject({ ok: false, code: 'NO_ACTIVE_PERIOD' });
  });
});
