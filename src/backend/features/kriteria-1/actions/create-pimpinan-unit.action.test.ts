import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type { SessionUser } from '@shared/types/session-user.type';
import { getTestDb } from '../../../../../tests/helpers/get-test-db';
import { clearEntryTables } from '../../../../../tests/helpers/clear-entry-tables';
import { createTestUserRow } from '../../../../../tests/helpers/create-test-user-row';
import { seedOrganisation } from '../../../db/seed/seed-organisation';
import { seedAcademicYears } from '../../../db/seed/seed-academic-years';
import { academicYearTable } from '../../../db/tables/academic-year.table';
import { dosenTable } from '../../../db/tables/dosen.table';
import { lkpsPeriodTable } from '../../../db/tables/lkps-period.table';
import { prodiTable } from '../../../db/tables/prodi.table';
import { pimpinanUnitTable } from '../../../db/tables/pimpinan-unit.table';

const { getSessionUser } = vi.hoisted(() => ({ getSessionUser: vi.fn() }));
vi.mock('../../../auth/get-session-user', () => ({ getSessionUser }));

const { createPimpinanUnitAction } = await import('./create-pimpinan-unit.action');

const db = getTestDb();
let prodiId: string;
let tsYearId: string;
let periodId: string;
const createdDosenIds: string[] = [];

function actor(id: string, roles: SessionUser['roles'], dosenId: string | null = null): SessionUser {
  return { id, name: `User ${id}`, email: `${id}@test.local`, roles, prodiId, dosenId, mustChangePassword: false };
}

/** Every field PRD §8.5 marks required, so V-01 passes and the entry is submittable. */
function completePimpinan(): Record<string, unknown> {
  return {
    unitKerja: 'Program Studi',
    namaKetua: 'Dr. Ketua',
    periodeJabatan: '2023–2027',
    pendidikanTerakhir: 'S3',
    jabatanFungsional: 'Lektor',
    tupoksi: 'Memimpin program studi.',
  };
}

beforeAll(async () => {
  await seedOrganisation(db);
  await seedAcademicYears(db);
  const [prodi] = await db.select({ id: prodiTable.id }).from(prodiTable).limit(1);
  prodiId = prodi!.id;
  // Not the earliest year: `assertPeriodOpen`/`resolvePeriodYears` need TS-1, TS-2, TS-3 behind it.
  const [tsYear] = await db.select({ id: academicYearTable.id }).from(academicYearTable).where(eq(academicYearTable.startYear, 2025)).limit(1);
  tsYearId = tsYear!.id;
  await createTestUserRow({ id: 'kaprodi-pu1a1-c', email: 'kaprodi-pu1a1-c@test.local', name: 'Kaprodi PU1A1 C' });
  await createTestUserRow({ id: 'adminprodi-pu1a1-c', email: 'adminprodi-pu1a1-c@test.local', name: 'Admin Prodi PU1A1 C' });
  await createTestUserRow({ id: 'dtpr-pu1a1-c', email: 'dtpr-pu1a1-c@test.local', name: 'DTPR PU1A1 C' });
});

beforeEach(async () => {
  await clearEntryTables();
  const [period] = await db.insert(lkpsPeriodTable).values({ prodiId, tsYearId, status: 'open', createdBy: 'kaprodi-pu1a1-c' }).returning({ id: lkpsPeriodTable.id });
  periodId = period!.id;

  getSessionUser.mockResolvedValue(actor('adminprodi-pu1a1-c', ['admin_prodi']));
});

afterAll(async () => {
  for (const id of createdDosenIds) await db.delete(dosenTable).where(eq(dosenTable.id, id));
  await clearEntryTables();
});

describe('createPimpinanUnitAction', () => {
  it('creates a draft from Unit Kerja alone', async () => {
    const result = await createPimpinanUnitAction({ intent: 'draft', unitKerja: 'Fakultas' });

    expect(result).toMatchObject({ ok: true, data: { status: 'draft', rowVersion: 1 } });
    const [row] = await db.select().from(pimpinanUnitTable);
    expect(row).toMatchObject({ periodId, prodiId, unitKerja: 'Fakultas', namaKetua: null });
  });

  it('submits once every required field is filled', async () => {
    const result = await createPimpinanUnitAction({ intent: 'submit', ...completePimpinan() });

    expect(result).toMatchObject({ ok: true, data: { status: 'submitted' } });
  });

  it('refuses a submit missing a required field, at the schema', async () => {
    // The schema's own `requireOnSubmit` superRefine catches this before saveEntry is ever
    // called — INVALID_INPUT with fieldErrors, not VALIDATION_FAILED, matching the established
    // pattern in `save-identitas-pengusul.action.test.ts`'s equivalent case.
    const result = await createPimpinanUnitAction({ intent: 'submit', unitKerja: 'Fakultas' });

    expect(result).toMatchObject({ ok: false, code: 'INVALID_INPUT' });
    if (result.ok) return;
    expect(result.fieldErrors?.namaKetua).toBe('Wajib diisi.');
    expect(await db.select().from(pimpinanUnitTable)).toHaveLength(0);
  });

  it('accepts "–" as a filled Jabatan Fungsional on submit', async () => {
    const result = await createPimpinanUnitAction({ intent: 'submit', ...completePimpinan(), jabatanFungsional: '–' });

    expect(result).toMatchObject({ ok: true, data: { status: 'submitted' } });
  });

  it('stores the picked Dosen id but never re-reads the Dosen for Nama Ketua etc.', async () => {
    const [dosen] = await db.insert(dosenTable).values({ prodiId, nidn: '9990001001', nama: '[Nama Dosen 1]', pendidikanTerakhir: 'S2', jabatanFungsional: 'Asisten Ahli' }).returning({ id: dosenTable.id });
    createdDosenIds.push(dosen!.id);

    await createPimpinanUnitAction({ intent: 'draft', unitKerja: 'Fakultas', dosenId: dosen!.id, namaKetua: 'Nama yang diketik pengguna', pendidikanTerakhir: 'S3' });

    const [row] = await db.select().from(pimpinanUnitTable);
    expect(row).toMatchObject({ dosenId: dosen!.id, namaKetua: 'Nama yang diketik pengguna', pendidikanTerakhir: 'S3' });
  });

  it('refuses an unknown Pendidikan Terakhir and a blank Unit Kerja', async () => {
    expect(await createPimpinanUnitAction({ intent: 'draft', unitKerja: 'Fakultas', pendidikanTerakhir: 'S4' })).toMatchObject({ ok: false, code: 'INVALID_INPUT' });
    expect(await createPimpinanUnitAction({ intent: 'draft', unitKerja: '' })).toMatchObject({ ok: false, code: 'INVALID_INPUT' });
  });

  it('refuses a DTPR (ownerMode prodi) and an absent session', async () => {
    getSessionUser.mockResolvedValue(actor('dtpr-pu1a1-c', ['dtpr']));
    expect(await createPimpinanUnitAction({ intent: 'draft', unitKerja: 'Fakultas' })).toMatchObject({ ok: false, code: 'FORBIDDEN' });

    getSessionUser.mockResolvedValue(null);
    expect(await createPimpinanUnitAction({ intent: 'draft', unitKerja: 'Fakultas' })).toMatchObject({ ok: false, code: 'UNAUTHENTICATED' });
  });

  it('refuses a locked period and a missing one', async () => {
    await db.update(lkpsPeriodTable).set({ status: 'locked', lockedAt: new Date() }).where(eq(lkpsPeriodTable.id, periodId));
    expect(await createPimpinanUnitAction({ intent: 'draft', unitKerja: 'Fakultas' })).toMatchObject({ ok: false, code: 'PERIOD_LOCKED' });

    await clearEntryTables();
    expect(await createPimpinanUnitAction({ intent: 'draft', unitKerja: 'Fakultas' })).toMatchObject({ ok: false, code: 'NO_ACTIVE_PERIOD' });
  });
});
