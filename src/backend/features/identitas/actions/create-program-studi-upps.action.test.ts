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
import { lkpsPeriodTable } from '../../../db/tables/lkps-period.table';
import { prodiTable } from '../../../db/tables/prodi.table';
import { refOptionTable } from '../../../db/tables/ref-option.table';
import { uppsProgramTable } from '../../../db/tables/upps-program.table';

const { getSessionUser } = vi.hoisted(() => ({ getSessionUser: vi.fn() }));
vi.mock('../../../auth/get-session-user', () => ({ getSessionUser }));

const { createProgramStudiUppsAction } = await import('./create-program-studi-upps.action');

const db = getTestDb();
let prodiId: string;
let tsYearId: string;
let periodId: string;
let peringkatId: string;

function actor(id: string, roles: SessionUser['roles'], dosenId: string | null = null): SessionUser {
  return { id, name: `User ${id}`, email: `${id}@test.local`, roles, prodiId, dosenId, mustChangePassword: false };
}

/** Every field PRD §8.2 marks required on "Ajukan", for an ordinary (not flagged) row. */
function completeProgram(): Record<string, unknown> {
  return {
    jenisProgram: 'Sarjana',
    namaPs: 'Teknik Informatika',
    peringkatId,
    skNomor: '[Nomor SK]',
    skTanggal: '2020-01-10',
    tanggalKadaluarsa: '2025-01-10',
    jumlahMahasiswaTs: 180,
  };
}

async function clearPeriodScopedRows(): Promise<void> {
  await db.delete(uppsProgramTable);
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
  await createTestUserRow({ id: 'kaprodi-idp-psc', email: 'kaprodi-idp-psc@test.local', name: 'Kaprodi IDP PSC' });
  await createTestUserRow({ id: 'adminprodi-idp-psc', email: 'adminprodi-idp-psc@test.local', name: 'Admin Prodi IDP PSC' });
  await createTestUserRow({ id: 'dtpr-idp-psc', email: 'dtpr-idp-psc@test.local', name: 'DTPR IDP PSC' });
});

beforeEach(async () => {
  await clearPeriodScopedRows();
  const [period] = await db
    .insert(lkpsPeriodTable)
    .values({ prodiId, tsYearId, status: 'open', createdBy: 'kaprodi-idp-psc' })
    .returning({ id: lkpsPeriodTable.id });
  periodId = period!.id;

  getSessionUser.mockResolvedValue(actor('adminprodi-idp-psc', ['admin_prodi']));
});

afterAll(clearPeriodScopedRows);

describe('createProgramStudiUppsAction', () => {
  it('creates a draft from the instrument’s two ID fields alone', async () => {
    const result = await createProgramStudiUppsAction({ intent: 'draft', jenisProgram: 'Magister', namaPs: 'Teknologi Pangan' });

    expect(result).toMatchObject({ ok: true, data: { status: 'draft', rowVersion: 1 } });
    const [row] = await db.select().from(uppsProgramTable);
    expect(row).toMatchObject({ periodId, prodiId, jenisProgram: 'Magister', namaPs: 'Teknologi Pangan', isSelf: false, skTanggal: null });
  });

  it('submits an ordinary row once every required field is filled', async () => {
    const result = await createProgramStudiUppsAction({ intent: 'submit', ...completeProgram() });

    expect(result).toMatchObject({ ok: true, data: { status: 'submitted' } });
  });

  it('refuses an expiry date that is not after the SK date (V-24)', async () => {
    const result = await createProgramStudiUppsAction({ intent: 'submit', ...completeProgram(), skTanggal: '2025-01-10', tanggalKadaluarsa: '2020-01-10' });

    expect(result).toMatchObject({ ok: false, code: 'VALIDATION_FAILED' });
    if (result.ok) return;
    expect(result.violations).toContainEqual({ ruleId: 'V-24', severity: 'error', field: 'tanggalKadaluarsa', message: 'Tanggal kedaluwarsa harus setelah tanggal SK.' });
    expect(await db.select().from(uppsProgramTable)).toHaveLength(0);
  });

  it('refuses a second "Program studi ini" row with V-24 rather than a database error', async () => {
    const first = await createProgramStudiUppsAction({ intent: 'draft', jenisProgram: 'Sarjana', namaPs: 'Sistem Informasi', isSelf: true });
    expect(first.ok).toBe(true);

    const second = await createProgramStudiUppsAction({ intent: 'draft', jenisProgram: 'Sarjana', namaPs: 'Sistem Informasi Bisnis', isSelf: true });

    expect(second).toMatchObject({ ok: false, code: 'VALIDATION_FAILED' });
    if (second.ok) return;
    expect(second.violations).toEqual([
      { ruleId: 'V-24', severity: 'error', field: 'isSelf', message: 'Hanya satu program studi yang dapat ditandai sebagai program studi ini.' },
    ]);
    expect(await db.select().from(uppsProgramTable)).toHaveLength(1);
  });

  it('allows a flagged row again once the previous one is deleted', async () => {
    await createProgramStudiUppsAction({ intent: 'draft', jenisProgram: 'Sarjana', namaPs: 'Sistem Informasi', isSelf: true });
    await db.update(uppsProgramTable).set({ deletedAt: new Date() });

    expect((await createProgramStudiUppsAction({ intent: 'draft', jenisProgram: 'Sarjana', namaPs: 'Sistem Informasi', isSelf: true })).ok).toBe(true);
  });

  it('never stores a typed student count on the flagged row: the instrument derives it', async () => {
    await createProgramStudiUppsAction({ intent: 'draft', jenisProgram: 'Sarjana', namaPs: 'Sistem Informasi', isSelf: true, jumlahMahasiswaTs: 999 });

    const [row] = await db.select().from(uppsProgramTable);
    expect(row).toMatchObject({ isSelf: true, jumlahMahasiswaTs: null });
  });

  it('keeps the typed student count on an ordinary row', async () => {
    await createProgramStudiUppsAction({ intent: 'draft', jenisProgram: 'Sarjana', namaPs: 'Teknik Informatika', jumlahMahasiswaTs: 180 });

    const [row] = await db.select().from(uppsProgramTable);
    expect(row).toMatchObject({ isSelf: false, jumlahMahasiswaTs: 180 });
  });

  it('refuses an unknown Jenis Program and a blank Nama Program Studi', async () => {
    expect(await createProgramStudiUppsAction({ intent: 'draft', jenisProgram: 'Spesialis', namaPs: 'X' })).toMatchObject({ ok: false, code: 'INVALID_INPUT' });
    expect(await createProgramStudiUppsAction({ intent: 'draft', jenisProgram: 'Sarjana', namaPs: '  ' })).toMatchObject({ ok: false, code: 'INVALID_INPUT' });
  });

  it('refuses a DTPR and an absent session', async () => {
    getSessionUser.mockResolvedValue(actor('dtpr-idp-psc', ['dtpr']));
    expect(await createProgramStudiUppsAction({ intent: 'draft', jenisProgram: 'Sarjana', namaPs: 'X' })).toMatchObject({ ok: false, code: 'FORBIDDEN' });

    getSessionUser.mockResolvedValue(null);
    expect(await createProgramStudiUppsAction({ intent: 'draft', jenisProgram: 'Sarjana', namaPs: 'X' })).toMatchObject({ ok: false, code: 'UNAUTHENTICATED' });
  });

  it('refuses a locked period and a missing one', async () => {
    await db.update(lkpsPeriodTable).set({ status: 'locked', lockedAt: new Date() }).where(eq(lkpsPeriodTable.id, periodId));
    expect(await createProgramStudiUppsAction({ intent: 'draft', jenisProgram: 'Sarjana', namaPs: 'X' })).toMatchObject({ ok: false, code: 'PERIOD_LOCKED' });

    await clearEntryTables();
    expect(await createProgramStudiUppsAction({ intent: 'draft', jenisProgram: 'Sarjana', namaPs: 'X' })).toMatchObject({ ok: false, code: 'NO_ACTIVE_PERIOD' });
  });
});
