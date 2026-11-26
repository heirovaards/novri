import { eq } from 'drizzle-orm';
import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type { SessionUser } from '@shared/types/session-user.type';
import { getTestDb } from '../../../../../tests/helpers/get-test-db';
import { clearEntryTables } from '../../../../../tests/helpers/clear-entry-tables';
import { createTestUserRow } from '../../../../../tests/helpers/create-test-user-row';
import { seedOrganisation } from '../../../db/seed/seed-organisation';
import { seedAcademicYears } from '../../../db/seed/seed-academic-years';
import { academicYearTable } from '../../../db/tables/academic-year.table';
import { lkpsPeriodTable } from '../../../db/tables/lkps-period.table';
import { prodiTable } from '../../../db/tables/prodi.table';
import { pimpinanUnitTable } from '../../../db/tables/pimpinan-unit.table';

const { getSessionUser } = vi.hoisted(() => ({ getSessionUser: vi.fn() }));
vi.mock('../../../auth/get-session-user', () => ({ getSessionUser }));

const { updatePimpinanUnitAction } = await import('./update-pimpinan-unit.action');

const db = getTestDb();
let prodiId: string;
let tsYearId: string;
let periodId: string;

function actor(id: string, roles: SessionUser['roles']): SessionUser {
  return { id, name: `User ${id}`, email: `${id}@test.local`, roles, prodiId, dosenId: null, mustChangePassword: false };
}

async function insertPimpinan(values: Partial<typeof pimpinanUnitTable.$inferInsert> = {}): Promise<string> {
  const [row] = await db.insert(pimpinanUnitTable).values({ prodiId, periodId, unitKerja: 'Fakultas', status: 'draft', ...values }).returning({ id: pimpinanUnitTable.id });
  return row!.id;
}

beforeAll(async () => {
  await seedOrganisation(db);
  await seedAcademicYears(db);
  const [prodi] = await db.select({ id: prodiTable.id }).from(prodiTable).limit(1);
  prodiId = prodi!.id;
  const [tsYear] = await db.select({ id: academicYearTable.id }).from(academicYearTable).where(eq(academicYearTable.startYear, 2025)).limit(1);
  tsYearId = tsYear!.id;
  await createTestUserRow({ id: 'kaprodi-pu1a1-u', email: 'kaprodi-pu1a1-u@test.local', name: 'Kaprodi PU1A1 U' });
  await createTestUserRow({ id: 'adminprodi-pu1a1-u', email: 'adminprodi-pu1a1-u@test.local', name: 'Admin Prodi PU1A1 U' });
});

beforeEach(async () => {
  await clearEntryTables();
  const [period] = await db.insert(lkpsPeriodTable).values({ prodiId, tsYearId, status: 'open', createdBy: 'kaprodi-pu1a1-u' }).returning({ id: lkpsPeriodTable.id });
  periodId = period!.id;

  getSessionUser.mockResolvedValue(actor('adminprodi-pu1a1-u', ['admin_prodi']));
});

afterAll(clearEntryTables);

describe('updatePimpinanUnitAction', () => {
  it('rewrites the row and bumps its version', async () => {
    const id = await insertPimpinan();

    const result = await updatePimpinanUnitAction({ intent: 'draft', id, rowVersion: 1, unitKerja: 'Program Studi', namaKetua: 'Dr. Ketua' });

    expect(result).toMatchObject({ ok: true, data: { id, rowVersion: 2 } });
    const [row] = await db.select().from(pimpinanUnitTable).where(eq(pimpinanUnitTable.id, id));
    expect(row).toMatchObject({ unitKerja: 'Program Studi', namaKetua: 'Dr. Ketua', rowVersion: 2 });
  });

  it('clears a field the user emptied', async () => {
    const id = await insertPimpinan({ namaKetua: 'Dr. Lama' });

    await updatePimpinanUnitAction({ intent: 'draft', id, rowVersion: 1, unitKerja: 'Fakultas', namaKetua: '' });

    const [row] = await db.select().from(pimpinanUnitTable).where(eq(pimpinanUnitTable.id, id));
    expect(row?.namaKetua).toBeNull();
  });

  it('refuses an update without an id or without a version', async () => {
    const id = await insertPimpinan();

    expect(await updatePimpinanUnitAction({ intent: 'draft', unitKerja: 'Fakultas' })).toMatchObject({ ok: false, code: 'INVALID_INPUT' });
    expect(await updatePimpinanUnitAction({ intent: 'draft', id, unitKerja: 'Fakultas' })).toMatchObject({ ok: false, code: 'INVALID_INPUT' });
  });

  it('refuses a stale version and an unknown id', async () => {
    const id = await insertPimpinan();

    expect(await updatePimpinanUnitAction({ intent: 'draft', id, rowVersion: 7, unitKerja: 'Fakultas' })).toMatchObject({ ok: false, code: 'CONFLICT' });
    expect(await updatePimpinanUnitAction({ intent: 'draft', id: randomUUID(), rowVersion: 1, unitKerja: 'Fakultas' })).toMatchObject({ ok: false, code: 'NOT_FOUND' });
  });

  it('submits a verified row back to submitted when a verifier edits it (PRD §7.2 rule 1)', async () => {
    const id = await insertPimpinan({
      status: 'verified',
      namaKetua: 'Dr. Ketua',
      periodeJabatan: '2023–2027',
      pendidikanTerakhir: 'S3',
      jabatanFungsional: 'Lektor',
      tupoksi: 'Memimpin program studi.',
    });

    const result = await updatePimpinanUnitAction({
      intent: 'submit',
      id,
      rowVersion: 1,
      unitKerja: 'Fakultas',
      namaKetua: 'Dr. Ketua',
      periodeJabatan: '2023–2027',
      pendidikanTerakhir: 'S3',
      jabatanFungsional: 'Lektor',
      tupoksi: 'Memimpin program studi.',
    });

    expect(result).toMatchObject({ ok: true, data: { status: 'submitted' } });
  });
});
