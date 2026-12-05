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
import { prasaranaTable } from '../../../db/tables/prasarana.table';
import { prodiTable } from '../../../db/tables/prodi.table';

const { getSessionUser } = vi.hoisted(() => ({ getSessionUser: vi.fn() }));
vi.mock('../../../auth/get-session-user', () => ({ getSessionUser }));

const { createPrasaranaAction } = await import('./create-prasarana.action');

const db = getTestDb();
let prodiId: string;
let tsYearId: string;
let periodId: string;

function actor(id: string, roles: SessionUser['roles']): SessionUser {
  return { id, name: `User ${id}`, email: `${id}@test.local`, roles, prodiId, dosenId: null, mustChangePassword: false };
}

async function uploadFile(name: string): Promise<string> {
  const [file] = await db
    .insert(fileTable)
    .values({ prodiId, storageKey: `test/${name}`, originalName: name, mime: 'application/pdf', sizeBytes: 100, sha256: name, uploadedBy: 'kaprodi-prasarana-csp' })
    .returning({ id: fileTable.id });
  return file!.id;
}

async function clearPeriodScopedRows(): Promise<void> {
  await db.delete(evidenceLinkTable);
  await db.delete(fileTable);
  await db.delete(prasaranaTable);
  await clearEntryTables();
}

beforeAll(async () => {
  await seedOrganisation(db);
  await seedAcademicYears(db);
  const [prodi] = await db.select({ id: prodiTable.id }).from(prodiTable).limit(1);
  prodiId = prodi!.id;

  const [ts] = await db.select({ id: academicYearTable.id }).from(academicYearTable).where(eq(academicYearTable.startYear, 2025)).limit(1);
  tsYearId = ts!.id;

  await createTestUserRow({ id: 'kaprodi-prasarana-csp', email: 'kaprodi-prasarana-csp@test.local', name: 'Kaprodi Prasarana CSP' });
  await createTestUserRow({ id: 'adminprodi-prasarana-csp', email: 'adminprodi-prasarana-csp@test.local', name: 'Admin Prodi Prasarana CSP' });
  await createTestUserRow({ id: 'dtpr-prasarana-csp', email: 'dtpr-prasarana-csp@test.local', name: 'DTPR Prasarana CSP' });
});

beforeEach(async () => {
  await clearPeriodScopedRows();
  const [period] = await db
    .insert(lkpsPeriodTable)
    .values({ prodiId, tsYearId, status: 'open', createdBy: 'kaprodi-prasarana-csp' })
    .returning({ id: lkpsPeriodTable.id });
  periodId = period!.id;

  getSessionUser.mockResolvedValue(actor('adminprodi-prasarana-csp', ['admin_prodi']));
});

afterAll(clearPeriodScopedRows);

describe('createPrasaranaAction', () => {
  it('creates a draft with only the identifying field', async () => {
    const result = await createPrasaranaAction({ intent: 'draft', nama: 'Laboratorium Jaringan' });

    expect(result).toMatchObject({ ok: true, data: { status: 'draft', rowVersion: 1 } });
    const [row] = await db.select().from(prasaranaTable);
    expect(row).toMatchObject({ prodiId, nama: 'Laboratorium Jaringan', usePenelitian: false, usePkm: false, usePendidikan: false });
  });

  it('submits once every required field, a usage and Link Bukti are present', async () => {
    const fileId = await uploadFile('bukti-lab.pdf');

    const result = await createPrasaranaAction({
      intent: 'submit',
      nama: 'Laboratorium Jaringan',
      dayaTampung: 20,
      luasM2: 36,
      kepemilikan: 'M',
      lisensi: 'L',
      perangkat: 'Komputer, switch, kabel LAN',
      usePenelitian: true,
      buktiFileIds: [fileId],
    });

    expect(result).toMatchObject({ ok: true, data: { status: 'submitted' } });
  });

  it('auto-verifies a Kaprodi’s own submission (D-12)', async () => {
    getSessionUser.mockResolvedValue(actor('kaprodi-prasarana-csp', ['kaprodi']));
    const fileId = await uploadFile('bukti-kaprodi.pdf');

    const result = await createPrasaranaAction({
      intent: 'submit',
      nama: 'Laboratorium Jaringan',
      dayaTampung: 20,
      luasM2: 36,
      kepemilikan: 'M',
      lisensi: 'L',
      perangkat: 'Komputer, switch, kabel LAN',
      usePkm: true,
      buktiFileIds: [fileId],
    });

    expect(result).toMatchObject({ ok: true, data: { status: 'verified' } });
  });

  it('refuses "Ajukan" without Link Bukti (V-02)', async () => {
    const result = await createPrasaranaAction({
      intent: 'submit',
      nama: 'Laboratorium Jaringan',
      dayaTampung: 20,
      luasM2: 36,
      kepemilikan: 'M',
      lisensi: 'L',
      perangkat: 'Komputer, switch, kabel LAN',
      usePenelitian: true,
    });

    expect(result).toMatchObject({ ok: false, code: 'VALIDATION_FAILED' });
    if (result.ok) return;
    expect(result.violations).toContainEqual({ ruleId: 'V-02', severity: 'error', field: 'bukti', message: 'Link Bukti wajib diunggah sebelum diajukan.' });
  });

  it('refuses "Ajukan" with every usage left unticked, at the schema', async () => {
    const result = await createPrasaranaAction({
      intent: 'submit',
      nama: 'Laboratorium Jaringan',
      dayaTampung: 20,
      luasM2: 36,
      kepemilikan: 'M',
      lisensi: 'L',
      perangkat: 'Komputer, switch, kabel LAN',
      buktiFileIds: [await uploadFile('bukti.pdf')],
    });

    expect(result).toMatchObject({ ok: false, code: 'INVALID_INPUT' });
  });

  it('refuses a second row with the same Nama Prasarana, case-insensitive (V-22)', async () => {
    await createPrasaranaAction({ intent: 'draft', nama: 'Laboratorium Jaringan' });

    const second = await createPrasaranaAction({ intent: 'draft', nama: 'laboratorium jaringan' });

    expect(second).toMatchObject({ ok: false, code: 'VALIDATION_FAILED' });
    if (second.ok) return;
    expect(second.violations).toContainEqual(expect.objectContaining({ ruleId: 'V-22', severity: 'error', message: 'laboratorium jaringan sudah ada di tabel ini.' }));
  });

  it('refuses a DTPR and an absent session', async () => {
    getSessionUser.mockResolvedValue(actor('dtpr-prasarana-csp', ['dtpr']));
    expect(await createPrasaranaAction({ intent: 'draft', nama: 'Laboratorium Jaringan' })).toMatchObject({ ok: false, code: 'FORBIDDEN' });

    getSessionUser.mockResolvedValue(null);
    expect(await createPrasaranaAction({ intent: 'draft', nama: 'Laboratorium Jaringan' })).toMatchObject({ ok: false, code: 'UNAUTHENTICATED' });
  });

  it('refuses a locked period and a missing one', async () => {
    await db.update(lkpsPeriodTable).set({ status: 'locked', lockedAt: new Date() }).where(eq(lkpsPeriodTable.id, periodId));
    expect(await createPrasaranaAction({ intent: 'draft', nama: 'Laboratorium Jaringan' })).toMatchObject({ ok: false, code: 'PERIOD_LOCKED' });

    await clearEntryTables();
    expect(await createPrasaranaAction({ intent: 'draft', nama: 'Laboratorium Jaringan' })).toMatchObject({ ok: false, code: 'NO_ACTIVE_PERIOD' });
  });
});
