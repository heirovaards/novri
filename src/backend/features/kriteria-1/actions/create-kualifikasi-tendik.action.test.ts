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
import { tendikKualifikasiTable } from '../../../db/tables/tendik-kualifikasi.table';

const { getSessionUser } = vi.hoisted(() => ({ getSessionUser: vi.fn() }));
vi.mock('../../../auth/get-session-user', () => ({ getSessionUser }));

const { createKualifikasiTendikAction } = await import('./create-kualifikasi-tendik.action');

const db = getTestDb();
let prodiId: string;
let tsYearId: string;
let pustakawanId: string;
let laboranId: string;

function actor(id: string, roles: SessionUser['roles'], dosenId: string | null = null): SessionUser {
  return { id, name: `User ${id}`, email: `${id}@test.local`, roles, prodiId, dosenId, mustChangePassword: false };
}

/** Every field PRD §8.9 marks required on "Ajukan". */
function completeRow(): Record<string, unknown> {
  return { jenisId: pustakawanId, nS3: 0, nS2: 1, nS1: 2, nD4: 0, nD3: 0, nD2: 0, nD1: 0, nSma: 1, unitKerja: 'Perpustakaan Pusat' };
}

async function clearPeriodScopedRows(): Promise<void> {
  await db.delete(tendikKualifikasiTable);
  await clearEntryTables();
}

beforeAll(async () => {
  await seedOrganisation(db);
  await seedAcademicYears(db);
  await seedReferenceLists(db);
  const [prodi] = await db.select({ id: prodiTable.id }).from(prodiTable).limit(1);
  prodiId = prodi!.id;
  // Not the earliest year: `assertPeriodOpen` needs TS-1, TS-2 and TS-3 behind the anchor.
  const years = await db.select({ id: academicYearTable.id }).from(academicYearTable).orderBy(academicYearTable.label).limit(5);
  tsYearId = years[4]!.id;
  const options = await db.select({ id: refOptionTable.id, label: refOptionTable.label }).from(refOptionTable).where(eq(refOptionTable.type, 'jenis_tendik'));
  pustakawanId = options.find((option) => option.label === 'Pustakawan')!.id;
  laboranId = options.find((option) => option.label === 'Laboran/Teknisi')!.id;
  await createTestUserRow({ id: 'kaprodi-tendik-c', email: 'kaprodi-tendik-c@test.local', name: 'Kaprodi Tendik C' });
  await createTestUserRow({ id: 'adminprodi-tendik-c', email: 'adminprodi-tendik-c@test.local', name: 'Admin Prodi Tendik C' });
  await createTestUserRow({ id: 'dtpr-tendik-c', email: 'dtpr-tendik-c@test.local', name: 'DTPR Tendik C' });
});

beforeEach(async () => {
  await clearPeriodScopedRows();
  await db.insert(lkpsPeriodTable).values({ prodiId, tsYearId, status: 'open', createdBy: 'kaprodi-tendik-c' });

  getSessionUser.mockResolvedValue(actor('adminprodi-tendik-c', ['admin_prodi']));
});

afterAll(clearPeriodScopedRows);

describe('createKualifikasiTendikAction', () => {
  it('creates a draft from Jenis Tenaga Kependidikan alone, pinned to the active period’s TS year', async () => {
    const result = await createKualifikasiTendikAction({ intent: 'draft', jenisId: pustakawanId });

    expect(result).toMatchObject({ ok: true, data: { status: 'draft', rowVersion: 1 } });
    const [row] = await db.select().from(tendikKualifikasiTable);
    expect(row).toMatchObject({ prodiId, academicYearId: tsYearId, jenisId: pustakawanId, nS3: null, unitKerja: null });
  });

  it('submits a complete row, accepting 0 on every count', async () => {
    const result = await createKualifikasiTendikAction({ intent: 'submit', ...completeRow() });

    expect(result).toMatchObject({ ok: true, data: { status: 'submitted' } });
  });

  it('refuses a submit missing any of the eight counts or Unit Kerja, at the schema', async () => {
    // The schema's own `requireOnSubmit` superRefine catches this before saveEntry is ever
    // called — INVALID_INPUT with fieldErrors, not VALIDATION_FAILED, matching the established
    // pattern in `save-identitas-pengusul.action.test.ts`'s equivalent case.
    const result = await createKualifikasiTendikAction({ intent: 'submit', jenisId: pustakawanId });

    expect(result).toMatchObject({ ok: false, code: 'INVALID_INPUT' });
    if (result.ok) return;
    expect(result.fieldErrors?.nS3).toBe('Wajib diisi.');
  });

  it('refuses a second row for the same jenis and year with V-22, rather than a database error', async () => {
    const first = await createKualifikasiTendikAction({ intent: 'draft', jenisId: pustakawanId });
    expect(first.ok).toBe(true);

    const second = await createKualifikasiTendikAction({ intent: 'submit', ...completeRow() });

    expect(second).toMatchObject({ ok: false, code: 'VALIDATION_FAILED' });
    if (second.ok) return;
    expect(second.violations).toContainEqual({ ruleId: 'V-22', severity: 'error', field: 'jenisId', message: 'Data tendik untuk jenis dan tahun ini sudah ada di tabel ini.' });
    expect(await db.select().from(tendikKualifikasiTable)).toHaveLength(1);
  });

  it('allows a second jenis in the same year', async () => {
    await createKualifikasiTendikAction({ intent: 'draft', jenisId: pustakawanId });

    const result = await createKualifikasiTendikAction({ intent: 'draft', jenisId: laboranId });

    expect(result.ok).toBe(true);
    expect(await db.select().from(tendikKualifikasiTable)).toHaveLength(2);
  });

  it('refuses an unknown Jenis Tenaga Kependidikan', async () => {
    expect(await createKualifikasiTendikAction({ intent: 'draft', jenisId: 'not-a-uuid' })).toMatchObject({ ok: false, code: 'INVALID_INPUT' });
  });

  it('refuses a DTPR (prodi-owned entity) and an absent session', async () => {
    getSessionUser.mockResolvedValue(actor('dtpr-tendik-c', ['dtpr']));
    expect(await createKualifikasiTendikAction({ intent: 'draft', jenisId: pustakawanId })).toMatchObject({ ok: false, code: 'FORBIDDEN' });

    getSessionUser.mockResolvedValue(null);
    expect(await createKualifikasiTendikAction({ intent: 'draft', jenisId: pustakawanId })).toMatchObject({ ok: false, code: 'UNAUTHENTICATED' });
  });

  it('refuses a locked period and a missing one', async () => {
    await db.update(lkpsPeriodTable).set({ status: 'locked', lockedAt: new Date() }).where(eq(lkpsPeriodTable.tsYearId, tsYearId));
    expect(await createKualifikasiTendikAction({ intent: 'draft', jenisId: pustakawanId })).toMatchObject({ ok: false, code: 'PERIOD_LOCKED' });

    await clearEntryTables();
    expect(await createKualifikasiTendikAction({ intent: 'draft', jenisId: pustakawanId })).toMatchObject({ ok: false, code: 'NO_ACTIVE_PERIOD' });
  });
});
