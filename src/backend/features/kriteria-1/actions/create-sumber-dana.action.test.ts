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
import { danaTable } from '../../../db/tables/dana.table';
import { danaTahunTable } from '../../../db/tables/dana-tahun.table';
import { evidenceLinkTable } from '../../../db/tables/evidence-link.table';
import { fileTable } from '../../../db/tables/file.table';
import { lkpsPeriodTable } from '../../../db/tables/lkps-period.table';
import { prodiTable } from '../../../db/tables/prodi.table';
import { refOptionTable } from '../../../db/tables/ref-option.table';

const { getSessionUser } = vi.hoisted(() => ({ getSessionUser: vi.fn() }));
vi.mock('../../../auth/get-session-user', () => ({ getSessionUser }));

const { createSumberDanaAction } = await import('./create-sumber-dana.action');

const db = getTestDb();
let prodiId: string;
let tsYearId: string;
let ts1YearId: string;
let ts2YearId: string;
let periodId: string;
let hibahId: string;

function actor(id: string, roles: SessionUser['roles']): SessionUser {
  return { id, name: `User ${id}`, email: `${id}@test.local`, roles, prodiId, dosenId: null, mustChangePassword: false };
}

async function uploadFile(name: string): Promise<string> {
  const [file] = await db
    .insert(fileTable)
    .values({ prodiId, storageKey: `test/${name}`, originalName: name, mime: 'application/pdf', sizeBytes: 100, sha256: name, uploadedBy: 'kaprodi-dana-csd' })
    .returning({ id: fileTable.id });
  return file!.id;
}

async function clearPeriodScopedRows(): Promise<void> {
  await db.delete(evidenceLinkTable);
  await db.delete(fileTable);
  await db.delete(danaTahunTable);
  await db.delete(danaTable);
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

  const [hibah] = await db.select({ id: refOptionTable.id }).from(refOptionTable).where(eq(refOptionTable.type, 'sumber_dana')).limit(1);
  hibahId = hibah!.id;

  await createTestUserRow({ id: 'kaprodi-dana-csd', email: 'kaprodi-dana-csd@test.local', name: 'Kaprodi Dana CSD' });
  await createTestUserRow({ id: 'adminprodi-dana-csd', email: 'adminprodi-dana-csd@test.local', name: 'Admin Prodi Dana CSD' });
  await createTestUserRow({ id: 'dtpr-dana-csd', email: 'dtpr-dana-csd@test.local', name: 'DTPR Dana CSD' });
});

beforeEach(async () => {
  await clearPeriodScopedRows();
  const [period] = await db
    .insert(lkpsPeriodTable)
    .values({ prodiId, tsYearId, status: 'open', createdBy: 'kaprodi-dana-csd' })
    .returning({ id: lkpsPeriodTable.id });
  periodId = period!.id;

  getSessionUser.mockResolvedValue(actor('adminprodi-dana-csd', ['admin_prodi']));
});

afterAll(clearPeriodScopedRows);

describe('createSumberDanaAction', () => {
  it('creates a draft identified by a reference option alone', async () => {
    const result = await createSumberDanaAction({ intent: 'draft', kategoriId: hibahId });

    expect(result).toMatchObject({ ok: true, data: { status: 'draft', rowVersion: 1 } });
    const [row] = await db.select().from(danaTable);
    expect(row).toMatchObject({ prodiId, kind: 'sumber', kategoriId: hibahId, labelCustom: null });
  });

  it('creates a draft identified by "Lainnya" free text alone', async () => {
    const result = await createSumberDanaAction({ intent: 'draft', labelCustom: 'Beasiswa Alumni' });

    expect(result).toMatchObject({ ok: true, data: { status: 'draft' } });
    const [row] = await db.select().from(danaTable);
    expect(row).toMatchObject({ kategoriId: null, labelCustom: 'Beasiswa Alumni' });
  });

  it('submits once the three years and Link Bukti are present, writing the dana_tahun rows', async () => {
    const fileId = await uploadFile('bukti-hibah.pdf');

    const result = await createSumberDanaAction({
      intent: 'submit',
      kategoriId: hibahId,
      years: { [ts2YearId]: 10_000_000, [ts1YearId]: 0, [tsYearId]: 20_000_000 },
      buktiFileIds: [fileId],
    });

    expect(result).toMatchObject({ ok: true, data: { status: 'submitted' } });
    if (!result.ok) return;
    const years = await db.select().from(danaTahunTable).where(eq(danaTahunTable.danaId, result.data.id));
    expect(years).toHaveLength(3);
    expect(years.find((year) => year.academicYearId === tsYearId)?.amountRp).toBe(20_000_000);
  });

  it('auto-verifies a Kaprodi’s own submission (D-12)', async () => {
    getSessionUser.mockResolvedValue(actor('kaprodi-dana-csd', ['kaprodi']));
    const fileId = await uploadFile('bukti-kaprodi.pdf');

    const result = await createSumberDanaAction({
      intent: 'submit',
      kategoriId: hibahId,
      years: { [ts2YearId]: 0, [ts1YearId]: 0, [tsYearId]: 0 },
      buktiFileIds: [fileId],
    });

    expect(result).toMatchObject({ ok: true, data: { status: 'verified' } });
  });

  it('refuses "Ajukan" without Link Bukti (V-02)', async () => {
    const result = await createSumberDanaAction({
      intent: 'submit',
      kategoriId: hibahId,
      years: { [ts2YearId]: 0, [ts1YearId]: 0, [tsYearId]: 0 },
    });

    expect(result).toMatchObject({ ok: false, code: 'VALIDATION_FAILED' });
    if (result.ok) return;
    expect(result.violations).toContainEqual({ ruleId: 'V-02', severity: 'error', field: 'bukti', message: 'Link Bukti wajib diunggah sebelum diajukan.' });
  });

  it('refuses "Ajukan" with a year left blank, at the schema', async () => {
    const result = await createSumberDanaAction({
      intent: 'submit',
      kategoriId: hibahId,
      years: { [ts2YearId]: null, [ts1YearId]: 0, [tsYearId]: 0 },
      buktiFileIds: [await uploadFile('bukti.pdf')],
    });

    expect(result).toMatchObject({ ok: false, code: 'INVALID_INPUT' });
  });

  it('refuses a second row for the same reference option (V-22)', async () => {
    await createSumberDanaAction({ intent: 'draft', kategoriId: hibahId });

    const second = await createSumberDanaAction({ intent: 'draft', kategoriId: hibahId });

    expect(second).toMatchObject({ ok: false, code: 'VALIDATION_FAILED' });
    if (second.ok) return;
    expect(second.violations).toContainEqual({ ruleId: 'V-22', severity: 'error', field: 'kategoriId', message: 'Sumber dana ini sudah ada di tabel ini.' });
  });

  it('never writes a Tabel 1.A.3 row: `kind` is fixed to "sumber" regardless of input', async () => {
    await createSumberDanaAction({ intent: 'draft', labelCustom: 'Riset', kind: 'penggunaan' });

    const [row] = await db.select().from(danaTable);
    expect(row?.kind).toBe('sumber');
  });

  it('refuses a DTPR and an absent session', async () => {
    getSessionUser.mockResolvedValue(actor('dtpr-dana-csd', ['dtpr']));
    expect(await createSumberDanaAction({ intent: 'draft', kategoriId: hibahId })).toMatchObject({ ok: false, code: 'FORBIDDEN' });

    getSessionUser.mockResolvedValue(null);
    expect(await createSumberDanaAction({ intent: 'draft', kategoriId: hibahId })).toMatchObject({ ok: false, code: 'UNAUTHENTICATED' });
  });

  it('refuses a locked period and a missing one', async () => {
    await db.update(lkpsPeriodTable).set({ status: 'locked', lockedAt: new Date() }).where(eq(lkpsPeriodTable.id, periodId));
    expect(await createSumberDanaAction({ intent: 'draft', kategoriId: hibahId })).toMatchObject({ ok: false, code: 'PERIOD_LOCKED' });

    await clearEntryTables();
    expect(await createSumberDanaAction({ intent: 'draft', kategoriId: hibahId })).toMatchObject({ ok: false, code: 'NO_ACTIVE_PERIOD' });
  });
});
