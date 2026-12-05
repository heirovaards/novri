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
import { lulusanTable } from '../../../db/tables/lulusan.table';
import { prodiTable } from '../../../db/tables/prodi.table';
import { assertPeriodOpen } from '../../period/lib/assert-period-open';

const { getSessionUser } = vi.hoisted(() => ({ getSessionUser: vi.fn() }));
vi.mock('../../../auth/get-session-user', () => ({ getSessionUser }));

const { saveDataLulusanAction } = await import('./save-data-lulusan.action');

const db = getTestDb();
let prodiId: string;
let tsYearId: string;
let period: ResolvedPeriod;

function actor(id: string, roles: SessionUser['roles'], dosenId: string | null = null): SessionUser {
  return { id, name: `User ${id}`, email: `${id}@test.local`, roles, prodiId, dosenId, mustChangePassword: false };
}

/** Every field PRD §8.17 marks required on "Ajukan", satisfying V-14's three containment checks. */
function completeRow(academicYearId: string): Record<string, unknown> {
  return {
    academicYearId,
    jumlahLulusan: 50,
    jumlahTerlacak: 40,
    rataTungguBulan: 3.5,
    infokom: 20,
    nonInfokom: 15,
    multinasional: 10,
    nasional: 20,
    wirausaha: 5,
  };
}

async function clearPeriodScopedRows(): Promise<void> {
  await db.delete(lulusanTable);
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
  await createTestUserRow({ id: 'kaprodi-lulusan', email: 'kaprodi-lulusan@test.local', name: 'Kaprodi Lulusan' });
  await createTestUserRow({ id: 'adminprodi-lulusan', email: 'adminprodi-lulusan@test.local', name: 'Admin Prodi Lulusan' });
  await createTestUserRow({ id: 'dtpr-lulusan', email: 'dtpr-lulusan@test.local', name: 'DTPR Lulusan' });
});

beforeEach(async () => {
  await clearPeriodScopedRows();
  await db.insert(lkpsPeriodTable).values({ prodiId, tsYearId, status: 'open', createdBy: 'kaprodi-lulusan' });
  period = await assertPeriodOpen(db, prodiId);

  getSessionUser.mockResolvedValue(actor('adminprodi-lulusan', ['admin_prodi']));
});

afterAll(clearPeriodScopedRows);

describe('saveDataLulusanAction', () => {
  it('saves a draft from Tahun Lulus alone', async () => {
    const result = await saveDataLulusanAction({ intent: 'draft', academicYearId: period.ts.id });

    expect(result).toMatchObject({ ok: true, data: { status: 'draft', rowVersion: 1 } });
    const [row] = await db.select().from(lulusanTable);
    expect(row).toMatchObject({ prodiId, academicYearId: period.ts.id, jumlahLulusan: null, jumlahTerlacak: null });
  });

  it('submits a complete row', async () => {
    const result = await saveDataLulusanAction({ intent: 'submit', ...completeRow(period.ts.id) });

    expect(result).toMatchObject({ ok: true, data: { status: 'submitted' } });
    const [row] = await db.select().from(lulusanTable);
    expect(row).toMatchObject({ status: 'submitted', submittedBy: 'adminprodi-lulusan', selfVerified: false });
  });

  it('lands a Kaprodi submit on verified with self_verified (D-12)', async () => {
    getSessionUser.mockResolvedValue(actor('kaprodi-lulusan', ['kaprodi']));

    const result = await saveDataLulusanAction({ intent: 'submit', ...completeRow(period.ts.id) });

    expect(result).toMatchObject({ ok: true, data: { status: 'verified' } });
    const [row] = await db.select().from(lulusanTable);
    expect(row).toMatchObject({ status: 'verified', selfVerified: true, verifiedBy: 'kaprodi-lulusan' });
  });

  it('refuses a submit whose required fields are missing, before any rule runs', async () => {
    const result = await saveDataLulusanAction({ intent: 'submit', academicYearId: period.ts.id });

    expect(result).toMatchObject({ ok: false, code: 'INVALID_INPUT' });
    if (result.ok) return;
    expect(result.fieldErrors?.jumlahLulusan).toBe('Wajib diisi.');
  });

  it('refuses a submit that violates V-14 (terlacak exceeds lulusan)', async () => {
    const result = await saveDataLulusanAction({ intent: 'submit', ...completeRow(period.ts.id), jumlahLulusan: 10, jumlahTerlacak: 40 });

    expect(result).toMatchObject({ ok: false, code: 'VALIDATION_FAILED' });
    expect(await db.select().from(lulusanTable)).toHaveLength(0);
  });

  it('updates the year’s row in place when given its id and version', async () => {
    const created = await saveDataLulusanAction({ intent: 'draft', academicYearId: period.ts.id, jumlahLulusan: 30 });
    expect(created.ok).toBe(true);
    if (!created.ok) return;

    const updated = await saveDataLulusanAction({ intent: 'draft', id: created.data.id, rowVersion: created.data.rowVersion, academicYearId: period.ts.id, jumlahLulusan: 45 });

    expect(updated).toMatchObject({ ok: true, data: { id: created.data.id, rowVersion: 2 } });
    const rows = await db.select().from(lulusanTable);
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ jumlahLulusan: 45 });
  });

  it('answers CONFLICT rather than inserting a second row for the same academic year', async () => {
    await saveDataLulusanAction({ intent: 'draft', academicYearId: period.ts.id, jumlahLulusan: 1 });

    const second = await saveDataLulusanAction({ intent: 'draft', academicYearId: period.ts.id, jumlahLulusan: 2 });

    expect(second).toMatchObject({ ok: false, code: 'CONFLICT' });
    expect(await db.select().from(lulusanTable)).toHaveLength(1);
  });

  it('allows a second year without conflict', async () => {
    await saveDataLulusanAction({ intent: 'draft', academicYearId: period.ts.id, jumlahLulusan: 1 });

    const result = await saveDataLulusanAction({ intent: 'draft', academicYearId: period.ts1.id, jumlahLulusan: 2 });

    expect(result.ok).toBe(true);
    expect(await db.select().from(lulusanTable)).toHaveLength(2);
  });

  it('refuses a stale rowVersion', async () => {
    const created = await saveDataLulusanAction({ intent: 'draft', academicYearId: period.ts.id });
    if (!created.ok) throw new Error('fixture failed');

    expect(
      await saveDataLulusanAction({ intent: 'draft', id: created.data.id, rowVersion: 7, academicYearId: period.ts.id, jumlahLulusan: 1 }),
    ).toMatchObject({ ok: false, code: 'CONFLICT' });
  });

  it('refuses a DTPR (prodi-owned entity) and an absent session', async () => {
    getSessionUser.mockResolvedValue(actor('dtpr-lulusan', ['dtpr']));
    expect(await saveDataLulusanAction({ intent: 'draft', academicYearId: period.ts.id })).toMatchObject({ ok: false, code: 'FORBIDDEN' });

    getSessionUser.mockResolvedValue(null);
    expect(await saveDataLulusanAction({ intent: 'draft', academicYearId: period.ts.id })).toMatchObject({ ok: false, code: 'UNAUTHENTICATED' });
  });

  it('refuses a locked period and a missing one', async () => {
    await db.update(lkpsPeriodTable).set({ status: 'locked', lockedAt: new Date() }).where(eq(lkpsPeriodTable.tsYearId, tsYearId));
    expect(await saveDataLulusanAction({ intent: 'draft', academicYearId: period.ts.id })).toMatchObject({ ok: false, code: 'PERIOD_LOCKED' });

    await clearEntryTables();
    expect(await saveDataLulusanAction({ intent: 'draft', academicYearId: period.ts.id })).toMatchObject({ ok: false, code: 'NO_ACTIVE_PERIOD' });
  });
});
