import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type { SessionUser } from '@shared/types/session-user.type';
import type { ResolvedPeriod } from '@shared/types/period.type';
import { kemampuanLulusanOptions } from '@shared/constants/kemampuan-lulusan-options';
import { getTestDb } from '../../../../../tests/helpers/get-test-db';
import { clearEntryTables } from '../../../../../tests/helpers/clear-entry-tables';
import { createTestUserRow } from '../../../../../tests/helpers/create-test-user-row';
import { seedOrganisation } from '../../../db/seed/seed-organisation';
import { seedAcademicYears } from '../../../db/seed/seed-academic-years';
import { academicYearTable } from '../../../db/tables/academic-year.table';
import { kepuasanItemTable } from '../../../db/tables/kepuasan-item.table';
import { kepuasanSurveyTable } from '../../../db/tables/kepuasan-survey.table';
import { lkpsPeriodTable } from '../../../db/tables/lkps-period.table';
import { prodiTable } from '../../../db/tables/prodi.table';
import { assertPeriodOpen } from '../../period/lib/assert-period-open';

const { getSessionUser } = vi.hoisted(() => ({ getSessionUser: vi.fn() }));
vi.mock('../../../auth/get-session-user', () => ({ getSessionUser }));

const { saveKepuasanPenggunaAction } = await import('./save-kepuasan-pengguna.action');

const db = getTestDb();
let prodiId: string;
let tsYearId: string;
let period: ResolvedPeriod;

function actor(id: string, roles: SessionUser['roles'], dosenId: string | null = null): SessionUser {
  return { id, name: `User ${id}`, email: `${id}@test.local`, roles, prodiId, dosenId, mustChangePassword: false };
}

function completeItem(overrides: Partial<Record<'pctSangatBaik' | 'pctBaik' | 'pctCukup' | 'pctKurang' | 'rencanaTindakLanjut', unknown>> = {}) {
  return { pctSangatBaik: 40, pctBaik: 30, pctCukup: 20, pctKurang: 10, rencanaTindakLanjut: 'Tingkatkan pelatihan.', ...overrides };
}

function completeInput(overrides: Record<string, unknown> = {}) {
  return { intent: 'submit' as const, jumlahResponden: 25, items: Array.from({ length: 7 }, () => completeItem()), ...overrides };
}

async function clearPeriodScopedRows(): Promise<void> {
  await db.delete(kepuasanItemTable);
  await db.delete(kepuasanSurveyTable);
  await clearEntryTables();
}

beforeAll(async () => {
  await seedOrganisation(db);
  await seedAcademicYears(db);
  const [prodi] = await db.select({ id: prodiTable.id }).from(prodiTable).limit(1);
  prodiId = prodi!.id;
  const years = await db.select({ id: academicYearTable.id }).from(academicYearTable).orderBy(academicYearTable.label).limit(5);
  tsYearId = years[4]!.id;
  await createTestUserRow({ id: 'kaprodi-kpg-save', email: 'kaprodi-kpg-save@test.local', name: 'Kaprodi KPG Save' });
  await createTestUserRow({ id: 'adminprodi-kpg-save', email: 'adminprodi-kpg-save@test.local', name: 'Admin Prodi KPG Save' });
  await createTestUserRow({ id: 'dtpr-kpg-save', email: 'dtpr-kpg-save@test.local', name: 'DTPR KPG Save' });
});

beforeEach(async () => {
  await clearPeriodScopedRows();
  await db.insert(lkpsPeriodTable).values({ prodiId, tsYearId, status: 'open', createdBy: 'kaprodi-kpg-save' });
  period = await assertPeriodOpen(db, prodiId);

  getSessionUser.mockResolvedValue(actor('adminprodi-kpg-save', ['admin_prodi']));
});

afterAll(clearPeriodScopedRows);

describe('saveKepuasanPenggunaAction', () => {
  it('saves a draft with no items filled, still writing all seven rows (always a full replace)', async () => {
    const result = await saveKepuasanPenggunaAction({ intent: 'draft' });

    expect(result).toMatchObject({ ok: true, data: { status: 'draft', rowVersion: 1 } });
    const [row] = await db.select().from(kepuasanSurveyTable);
    expect(row).toMatchObject({ prodiId, academicYearId: period.ts.id, jumlahResponden: null });
    const items = await db.select().from(kepuasanItemTable);
    expect(items).toHaveLength(7);
    expect(items.every((item) => item.pctSangatBaik === null && item.rencanaTindakLanjut === null)).toBe(true);
  });

  it('submits a complete record and writes exactly seven items keyed by kemampuanLulusanOptions', async () => {
    const result = await saveKepuasanPenggunaAction(completeInput());

    expect(result).toMatchObject({ ok: true, data: { status: 'submitted' } });
    const items = await db.select().from(kepuasanItemTable).orderBy(kepuasanItemTable.kemampuan);
    expect(items).toHaveLength(7);
    expect(new Set(items.map((item) => item.kemampuan))).toEqual(new Set(kemampuanLulusanOptions));
    const first = items.find((item) => item.kemampuan === kemampuanLulusanOptions[0])!;
    expect(Number(first.pctSangatBaik)).toBe(40);
    expect(first.rencanaTindakLanjut).toBe('Tingkatkan pelatihan.');
  });

  it('refuses a submit whose required fields are missing, before any rule runs', async () => {
    const result = await saveKepuasanPenggunaAction({ intent: 'submit' });

    expect(result).toMatchObject({ ok: false, code: 'INVALID_INPUT' });
    if (result.ok) return;
    expect(result.fieldErrors?.jumlahResponden).toBe('Wajib diisi.');
  });

  it('lands a Kaprodi submit on verified with self_verified (D-12)', async () => {
    getSessionUser.mockResolvedValue(actor('kaprodi-kpg-save', ['kaprodi']));

    const result = await saveKepuasanPenggunaAction(completeInput());

    expect(result).toMatchObject({ ok: true, data: { status: 'verified' } });
    const [row] = await db.select().from(kepuasanSurveyTable);
    expect(row).toMatchObject({ status: 'verified', selfVerified: true, verifiedBy: 'kaprodi-kpg-save' });
  });

  it('refuses a submit whose percentages do not sum to 100 (V-15)', async () => {
    const items = Array.from({ length: 7 }, () => completeItem());
    items[0] = completeItem({ pctKurang: 50 });

    const result = await saveKepuasanPenggunaAction(completeInput({ items }));

    expect(result).toMatchObject({ ok: false, code: 'VALIDATION_FAILED' });
    if (result.ok) return;
    expect(result.violations?.some((violation) => violation.ruleId === 'V-15')).toBe(true);
    expect(await db.select().from(kepuasanSurveyTable)).toHaveLength(0);
  });

  it('updates the row in place and fully replaces its items (full replace, not a diff)', async () => {
    const created = await saveKepuasanPenggunaAction(completeInput({ intent: 'draft' }));
    expect(created.ok).toBe(true);
    if (!created.ok) return;

    const changedItems = Array.from({ length: 7 }, () => completeItem());
    changedItems[2] = completeItem({ pctSangatBaik: 55, pctBaik: 15, pctCukup: 20, pctKurang: 10, rencanaTindakLanjut: 'Revisi.' });

    const updated = await saveKepuasanPenggunaAction({ intent: 'draft', id: created.data.id, rowVersion: created.data.rowVersion, jumlahResponden: 30, items: changedItems });

    expect(updated).toMatchObject({ ok: true, data: { id: created.data.id, rowVersion: 2 } });
    const items = await db.select().from(kepuasanItemTable);
    expect(items).toHaveLength(7);
    const changed = items.find((item) => item.kemampuan === kemampuanLulusanOptions[2])!;
    expect(Number(changed.pctSangatBaik)).toBe(55);
    expect(changed.rencanaTindakLanjut).toBe('Revisi.');
  });

  it('answers CONFLICT rather than inserting a second row for TS', async () => {
    await saveKepuasanPenggunaAction({ intent: 'draft', jumlahResponden: 10 });

    const second = await saveKepuasanPenggunaAction({ intent: 'draft', jumlahResponden: 20 });

    expect(second).toMatchObject({ ok: false, code: 'CONFLICT' });
    expect(await db.select().from(kepuasanSurveyTable)).toHaveLength(1);
  });

  it('refuses a stale rowVersion', async () => {
    const created = await saveKepuasanPenggunaAction({ intent: 'draft', jumlahResponden: 10 });
    if (!created.ok) throw new Error('fixture failed');

    expect(await saveKepuasanPenggunaAction({ intent: 'draft', id: created.data.id, rowVersion: 7, jumlahResponden: 99 })).toMatchObject({ ok: false, code: 'CONFLICT' });
  });

  it('refuses a DTPR (prodi-owned entity) and an absent session', async () => {
    getSessionUser.mockResolvedValue(actor('dtpr-kpg-save', ['dtpr']));
    expect(await saveKepuasanPenggunaAction({ intent: 'draft' })).toMatchObject({ ok: false, code: 'FORBIDDEN' });

    getSessionUser.mockResolvedValue(null);
    expect(await saveKepuasanPenggunaAction({ intent: 'draft' })).toMatchObject({ ok: false, code: 'UNAUTHENTICATED' });
  });

  it('refuses a locked period and a missing one', async () => {
    await db.update(lkpsPeriodTable).set({ status: 'locked', lockedAt: new Date() }).where(eq(lkpsPeriodTable.tsYearId, tsYearId));
    expect(await saveKepuasanPenggunaAction({ intent: 'draft' })).toMatchObject({ ok: false, code: 'PERIOD_LOCKED' });

    await clearEntryTables();
    expect(await saveKepuasanPenggunaAction({ intent: 'draft' })).toMatchObject({ ok: false, code: 'NO_ACTIVE_PERIOD' });
  });
});
