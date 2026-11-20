import { eq } from 'drizzle-orm';
import { randomUUID } from 'node:crypto';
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

const { updateProgramStudiUppsAction } = await import('./update-program-studi-upps.action');

const db = getTestDb();
let prodiId: string;
let tsYearId: string;
let periodId: string;
let peringkatId: string;

function actor(id: string, roles: SessionUser['roles'], dosenId: string | null = null): SessionUser {
  return { id, name: `User ${id}`, email: `${id}@test.local`, roles, prodiId, dosenId, mustChangePassword: false };
}

async function insertProgram(values: Partial<typeof uppsProgramTable.$inferInsert> = {}): Promise<string> {
  const [row] = await db
    .insert(uppsProgramTable)
    .values({ prodiId, periodId, jenisProgram: 'Sarjana', namaPs: 'Teknik Informatika', status: 'draft', ...values })
    .returning({ id: uppsProgramTable.id });
  return row!.id;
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
  await createTestUserRow({ id: 'kaprodi-idp-psu', email: 'kaprodi-idp-psu@test.local', name: 'Kaprodi IDP PSU' });
  await createTestUserRow({ id: 'adminprodi-idp-psu', email: 'adminprodi-idp-psu@test.local', name: 'Admin Prodi IDP PSU' });
});

beforeEach(async () => {
  await clearPeriodScopedRows();
  const [period] = await db
    .insert(lkpsPeriodTable)
    .values({ prodiId, tsYearId, status: 'open', createdBy: 'kaprodi-idp-psu' })
    .returning({ id: lkpsPeriodTable.id });
  periodId = period!.id;

  getSessionUser.mockResolvedValue(actor('adminprodi-idp-psu', ['admin_prodi']));
});

afterAll(clearPeriodScopedRows);

describe('updateProgramStudiUppsAction', () => {
  it('rewrites the row and bumps its version', async () => {
    const id = await insertProgram();

    const result = await updateProgramStudiUppsAction({ intent: 'draft', id, rowVersion: 1, jenisProgram: 'Magister', namaPs: 'Teknologi Pangan', skNomor: '[Nomor SK]' });

    expect(result).toMatchObject({ ok: true, data: { id, rowVersion: 2 } });
    const [row] = await db.select().from(uppsProgramTable).where(eq(uppsProgramTable.id, id));
    expect(row).toMatchObject({ jenisProgram: 'Magister', namaPs: 'Teknologi Pangan', skNomor: '[Nomor SK]', rowVersion: 2 });
  });

  it('clears a field the user emptied', async () => {
    const id = await insertProgram({ skNomor: '[Nomor SK]' });

    await updateProgramStudiUppsAction({ intent: 'draft', id, rowVersion: 1, jenisProgram: 'Sarjana', namaPs: 'Teknik Informatika', skNomor: '' });

    const [row] = await db.select().from(uppsProgramTable).where(eq(uppsProgramTable.id, id));
    expect(row?.skNomor).toBeNull();
  });

  it('lets the row that already holds the flag keep it', async () => {
    const id = await insertProgram({ namaPs: 'Sistem Informasi', isSelf: true });

    const result = await updateProgramStudiUppsAction({ intent: 'draft', id, rowVersion: 1, jenisProgram: 'Sarjana', namaPs: 'Sistem Informasi', isSelf: true });

    expect(result.ok).toBe(true);
  });

  it('refuses taking the flag while another row holds it (V-24)', async () => {
    await insertProgram({ namaPs: 'Sistem Informasi', isSelf: true });
    const other = await insertProgram({ namaPs: 'Teknik Informatika' });

    const result = await updateProgramStudiUppsAction({ intent: 'draft', id: other, rowVersion: 1, jenisProgram: 'Sarjana', namaPs: 'Teknik Informatika', isSelf: true });

    expect(result).toMatchObject({ ok: false, code: 'VALIDATION_FAILED' });
    if (result.ok) return;
    expect(result.violations?.[0]).toMatchObject({ ruleId: 'V-24', field: 'isSelf' });
    const [row] = await db.select().from(uppsProgramTable).where(eq(uppsProgramTable.id, other));
    expect(row).toMatchObject({ isSelf: false, rowVersion: 1 });
  });

  it('drops a typed student count when the flag is taken on', async () => {
    const id = await insertProgram({ jumlahMahasiswaTs: 180 });

    await updateProgramStudiUppsAction({ intent: 'draft', id, rowVersion: 1, jenisProgram: 'Sarjana', namaPs: 'Sistem Informasi', isSelf: true, jumlahMahasiswaTs: 200 });

    const [row] = await db.select().from(uppsProgramTable).where(eq(uppsProgramTable.id, id));
    expect(row).toMatchObject({ isSelf: true, jumlahMahasiswaTs: null });
  });

  it('refuses an update without an id or without a version', async () => {
    const id = await insertProgram();

    expect(await updateProgramStudiUppsAction({ intent: 'draft', jenisProgram: 'Sarjana', namaPs: 'X' })).toMatchObject({ ok: false, code: 'INVALID_INPUT' });
    expect(await updateProgramStudiUppsAction({ intent: 'draft', id, jenisProgram: 'Sarjana', namaPs: 'X' })).toMatchObject({ ok: false, code: 'INVALID_INPUT' });
  });

  it('refuses a stale version and an unknown id', async () => {
    const id = await insertProgram();

    expect(await updateProgramStudiUppsAction({ intent: 'draft', id, rowVersion: 7, jenisProgram: 'Sarjana', namaPs: 'X' })).toMatchObject({ ok: false, code: 'CONFLICT' });
    expect(await updateProgramStudiUppsAction({ intent: 'draft', id: randomUUID(), rowVersion: 1, jenisProgram: 'Sarjana', namaPs: 'X' })).toMatchObject({ ok: false, code: 'NOT_FOUND' });
  });

  it('submits a verified row back to submitted when a verifier edits it', async () => {
    const id = await insertProgram({ peringkatId, skNomor: '[Nomor SK]', skTanggal: '2020-01-10', tanggalKadaluarsa: '2025-01-10', jumlahMahasiswaTs: 180 });

    const result = await updateProgramStudiUppsAction({
      intent: 'submit',
      id,
      rowVersion: 1,
      jenisProgram: 'Sarjana',
      namaPs: 'Teknik Informatika',
      peringkatId,
      skNomor: '[Nomor SK]',
      skTanggal: '2020-01-10',
      tanggalKadaluarsa: '2025-01-10',
      jumlahMahasiswaTs: 180,
    });

    expect(result).toMatchObject({ ok: true, data: { status: 'submitted' } });
  });
});
