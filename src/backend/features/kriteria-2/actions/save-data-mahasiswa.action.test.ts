import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type { SessionUser } from '@shared/types/session-user.type';
import type { ResolvedPeriod } from '@shared/types/period.type';
import { getTestDb } from '../../../../../tests/helpers/get-test-db';
import { clearEntryTables } from '../../../../../tests/helpers/clear-entry-tables';
import { createTestUserRow } from '../../../../../tests/helpers/create-test-user-row';
import { seedOrganisation } from '../../../db/seed/seed-organisation';
import { seedAcademicYears } from '../../../db/seed/seed-academic-years';
import { academicYearTable } from '../../../db/tables/academic-year.table';
import { lkpsPeriodTable } from '../../../db/tables/lkps-period.table';
import { mhsDataTable } from '../../../db/tables/mhs-data.table';
import { prodiTable } from '../../../db/tables/prodi.table';
import { assertPeriodOpen } from '../../period/lib/assert-period-open';

const { getSessionUser } = vi.hoisted(() => ({ getSessionUser: vi.fn() }));
vi.mock('../../../auth/get-session-user', () => ({ getSessionUser }));

const { saveDataMahasiswaAction } = await import('./save-data-mahasiswa.action');

const db = getTestDb();
let prodiId: string;
let tsYearId: string;
let period: ResolvedPeriod;

function actor(id: string, roles: SessionUser['roles'], dosenId: string | null = null): SessionUser {
  return { id, name: `User ${id}`, email: `${id}@test.local`, roles, prodiId, dosenId, mustChangePassword: false };
}

/** Every field PRD §8.11 marks required on "Ajukan". */
function completeRow(academicYearId: string): Record<string, unknown> {
  return {
    academicYearId,
    dayaTampung: 100,
    pendaftar: 50,
    pendaftarAfirmasi: 5,
    pendaftarKk: 2,
    baruRegDiterima: 20,
    baruRegAfirmasi: 3,
    baruRegKk: 1,
    baruRplDiterima: 2,
    baruRplAfirmasi: 0,
    baruRplKk: 0,
    aktifRegDiterima: 60,
    aktifRegAfirmasi: 4,
    aktifRegKk: 1,
    aktifRplDiterima: 3,
    aktifRplAfirmasi: 0,
    aktifRplKk: 0,
  };
}

async function clearPeriodScopedRows(): Promise<void> {
  await db.delete(mhsDataTable);
  await clearEntryTables();
}

beforeAll(async () => {
  await seedOrganisation(db);
  await seedAcademicYears(db);
  const [prodi] = await db.select({ id: prodiTable.id }).from(prodiTable).limit(1);
  prodiId = prodi!.id;
  // Not the earliest year: `assertPeriodOpen` needs TS-1, TS-2 and TS-3 behind the anchor.
  const years = await db.select({ id: academicYearTable.id }).from(academicYearTable).orderBy(academicYearTable.label).limit(5);
  tsYearId = years[4]!.id;
  await createTestUserRow({ id: 'kaprodi-mhs-data', email: 'kaprodi-mhs-data@test.local', name: 'Kaprodi Mhs Data' });
  await createTestUserRow({ id: 'adminprodi-mhs-data', email: 'adminprodi-mhs-data@test.local', name: 'Admin Prodi Mhs Data' });
  await createTestUserRow({ id: 'dtpr-mhs-data', email: 'dtpr-mhs-data@test.local', name: 'DTPR Mhs Data' });
});

beforeEach(async () => {
  await clearPeriodScopedRows();
  await db.insert(lkpsPeriodTable).values({ prodiId, tsYearId, status: 'open', createdBy: 'kaprodi-mhs-data' });
  period = await assertPeriodOpen(db, prodiId);

  getSessionUser.mockResolvedValue(actor('adminprodi-mhs-data', ['admin_prodi']));
});

afterAll(clearPeriodScopedRows);

describe('saveDataMahasiswaAction', () => {
  it('saves a draft from Tahun Akademik alone', async () => {
    const result = await saveDataMahasiswaAction({ intent: 'draft', academicYearId: period.ts.id });

    expect(result).toMatchObject({ ok: true, data: { status: 'draft', rowVersion: 1 } });
    const [row] = await db.select().from(mhsDataTable);
    expect(row).toMatchObject({ prodiId, academicYearId: period.ts.id, dayaTampung: null, pendaftar: null });
  });

  it('submits a complete row', async () => {
    const result = await saveDataMahasiswaAction({ intent: 'submit', ...completeRow(period.ts.id) });

    expect(result).toMatchObject({ ok: true, data: { status: 'submitted' } });
    const [row] = await db.select().from(mhsDataTable);
    expect(row).toMatchObject({ status: 'submitted', submittedBy: 'adminprodi-mhs-data', selfVerified: false });
  });

  it('lands a Kaprodi submit on verified with self_verified (D-12)', async () => {
    getSessionUser.mockResolvedValue(actor('kaprodi-mhs-data', ['kaprodi']));

    const result = await saveDataMahasiswaAction({ intent: 'submit', ...completeRow(period.ts.id) });

    expect(result).toMatchObject({ ok: true, data: { status: 'verified' } });
    const [row] = await db.select().from(mhsDataTable);
    expect(row).toMatchObject({ status: 'verified', selfVerified: true, verifiedBy: 'kaprodi-mhs-data' });
  });

  it('refuses a submit whose required fields are missing, before any rule runs', async () => {
    const result = await saveDataMahasiswaAction({ intent: 'submit', academicYearId: period.ts.id });

    expect(result).toMatchObject({ ok: false, code: 'INVALID_INPUT' });
    if (result.ok) return;
    expect(result.fieldErrors?.dayaTampung).toBe('Wajib diisi.');
  });

  it('updates the year’s row in place when given its id and version', async () => {
    const created = await saveDataMahasiswaAction({ intent: 'draft', academicYearId: period.ts.id, dayaTampung: 80 });
    expect(created.ok).toBe(true);
    if (!created.ok) return;

    const updated = await saveDataMahasiswaAction({ intent: 'draft', id: created.data.id, rowVersion: created.data.rowVersion, academicYearId: period.ts.id, dayaTampung: 120 });

    expect(updated).toMatchObject({ ok: true, data: { id: created.data.id, rowVersion: 2 } });
    const rows = await db.select().from(mhsDataTable);
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ dayaTampung: 120 });
  });

  it('answers CONFLICT rather than inserting a second row for the same academic year', async () => {
    await saveDataMahasiswaAction({ intent: 'draft', academicYearId: period.ts.id, dayaTampung: 1 });

    const second = await saveDataMahasiswaAction({ intent: 'draft', academicYearId: period.ts.id, dayaTampung: 2 });

    expect(second).toMatchObject({ ok: false, code: 'CONFLICT' });
    expect(await db.select().from(mhsDataTable)).toHaveLength(1);
  });

  it('allows a second year without conflict', async () => {
    await saveDataMahasiswaAction({ intent: 'draft', academicYearId: period.ts.id, dayaTampung: 1 });

    const result = await saveDataMahasiswaAction({ intent: 'draft', academicYearId: period.ts1.id, dayaTampung: 2 });

    expect(result.ok).toBe(true);
    expect(await db.select().from(mhsDataTable)).toHaveLength(2);
  });

  it('refuses a stale rowVersion', async () => {
    const created = await saveDataMahasiswaAction({ intent: 'draft', academicYearId: period.ts.id });
    if (!created.ok) throw new Error('fixture failed');

    expect(
      await saveDataMahasiswaAction({ intent: 'draft', id: created.data.id, rowVersion: 7, academicYearId: period.ts.id, dayaTampung: 1 }),
    ).toMatchObject({ ok: false, code: 'CONFLICT' });
  });

  it('refuses a DTPR (prodi-owned entity) and an absent session', async () => {
    getSessionUser.mockResolvedValue(actor('dtpr-mhs-data', ['dtpr']));
    expect(await saveDataMahasiswaAction({ intent: 'draft', academicYearId: period.ts.id })).toMatchObject({ ok: false, code: 'FORBIDDEN' });

    getSessionUser.mockResolvedValue(null);
    expect(await saveDataMahasiswaAction({ intent: 'draft', academicYearId: period.ts.id })).toMatchObject({ ok: false, code: 'UNAUTHENTICATED' });
  });

  it('refuses a locked period and a missing one', async () => {
    await db.update(lkpsPeriodTable).set({ status: 'locked', lockedAt: new Date() }).where(eq(lkpsPeriodTable.tsYearId, tsYearId));
    expect(await saveDataMahasiswaAction({ intent: 'draft', academicYearId: period.ts.id })).toMatchObject({ ok: false, code: 'PERIOD_LOCKED' });

    await clearEntryTables();
    expect(await saveDataMahasiswaAction({ intent: 'draft', academicYearId: period.ts.id })).toMatchObject({ ok: false, code: 'NO_ACTIVE_PERIOD' });
  });
});
