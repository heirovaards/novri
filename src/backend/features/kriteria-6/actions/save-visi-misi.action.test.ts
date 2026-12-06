import { eq } from 'drizzle-orm';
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
import { visiMisiTable } from '../../../db/tables/visi-misi.table';

const { getSessionUser } = vi.hoisted(() => ({ getSessionUser: vi.fn() }));
vi.mock('../../../auth/get-session-user', () => ({ getSessionUser }));

const { saveVisiMisiAction } = await import('./save-visi-misi.action');

const db = getTestDb();
let prodiId: string;
let tsYearId: string;
let periodId: string;

function actor(id: string, roles: SessionUser['roles']): SessionUser {
  return { id, name: `User ${id}`, email: `${id}@test.local`, roles, prodiId, dosenId: null, mustChangePassword: false };
}

/** Every field PRD §8.34 marks required on "Ajukan". */
function completeVisiMisi(): Record<string, unknown> {
  return { visiPt: 'Visi PT', visiUpps: 'Visi UPPS', visiKeilmuanPs: 'Visi Keilmuan PS', misiPt: 'Misi PT', misiUpps: 'Misi UPPS' };
}

async function clearPeriodScopedRows(): Promise<void> {
  await db.delete(visiMisiTable);
  await clearEntryTables();
}

beforeAll(async () => {
  await seedOrganisation(db);
  await seedAcademicYears(db);
  const [prodi] = await db.select({ id: prodiTable.id }).from(prodiTable).limit(1);
  prodiId = prodi!.id;
  const years = await db.select({ id: academicYearTable.id }).from(academicYearTable).orderBy(academicYearTable.label).limit(5);
  tsYearId = years[4]!.id;
  await createTestUserRow({ id: 'kaprodi-vm-save', email: 'kaprodi-vm-save@test.local', name: 'Kaprodi VM Save' });
  await createTestUserRow({ id: 'adminprodi-vm-save', email: 'adminprodi-vm-save@test.local', name: 'Admin Prodi VM Save' });
  await createTestUserRow({ id: 'dtpr-vm-save', email: 'dtpr-vm-save@test.local', name: 'DTPR VM Save' });
});

beforeEach(async () => {
  await clearPeriodScopedRows();
  const [period] = await db.insert(lkpsPeriodTable).values({ prodiId, tsYearId, status: 'open', createdBy: 'kaprodi-vm-save' }).returning({ id: lkpsPeriodTable.id });
  periodId = period!.id;

  getSessionUser.mockResolvedValue(actor('adminprodi-vm-save', ['admin_prodi']));
});

afterAll(clearPeriodScopedRows);

describe('saveVisiMisiAction', () => {
  it('saves a draft with every field blank', async () => {
    const result = await saveVisiMisiAction({ intent: 'draft' });

    expect(result).toMatchObject({ ok: true, data: { status: 'draft', rowVersion: 1 } });
    const [row] = await db.select().from(visiMisiTable);
    expect(row).toMatchObject({ periodId, prodiId, visiPt: null });
  });

  it('accepts a submit once all five fields are filled', async () => {
    const result = await saveVisiMisiAction({ intent: 'submit', ...completeVisiMisi() });

    expect(result).toMatchObject({ ok: true, data: { status: 'submitted' } });
    const [row] = await db.select().from(visiMisiTable);
    expect(row).toMatchObject({ status: 'submitted', ...completeVisiMisi() });
  });

  it('preserves line breaks', async () => {
    await saveVisiMisiAction({ intent: 'draft', visiPt: 'Baris 1\nBaris 2' });

    const [row] = await db.select().from(visiMisiTable);
    expect(row?.visiPt).toBe('Baris 1\nBaris 2');
  });

  it('lands a Kaprodi submit on verified (D-12)', async () => {
    getSessionUser.mockResolvedValue(actor('kaprodi-vm-save', ['kaprodi']));

    const result = await saveVisiMisiAction({ intent: 'submit', ...completeVisiMisi() });

    expect(result).toMatchObject({ ok: true, data: { status: 'verified' } });
  });

  it('updates the period’s row in place when given its id and version', async () => {
    const created = await saveVisiMisiAction({ intent: 'draft', visiPt: 'Lama' });
    expect(created.ok).toBe(true);
    if (!created.ok) return;

    const updated = await saveVisiMisiAction({ intent: 'draft', id: created.data.id, rowVersion: created.data.rowVersion, visiPt: 'Baru' });

    expect(updated).toMatchObject({ ok: true, data: { id: created.data.id, rowVersion: 2 } });
    const rows = await db.select().from(visiMisiTable);
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ visiPt: 'Baru' });
  });

  it('answers CONFLICT rather than inserting a second row for the period', async () => {
    await saveVisiMisiAction({ intent: 'draft', visiPt: 'Pertama' });

    const second = await saveVisiMisiAction({ intent: 'draft', visiPt: 'Kedua' });

    expect(second).toMatchObject({ ok: false, code: 'CONFLICT' });
    expect(await db.select().from(visiMisiTable)).toHaveLength(1);
  });

  it('refuses a stale rowVersion', async () => {
    const created = await saveVisiMisiAction({ intent: 'draft', visiPt: 'Pertama' });
    if (!created.ok) throw new Error('fixture failed');

    expect(await saveVisiMisiAction({ intent: 'draft', id: created.data.id, rowVersion: 7, visiPt: 'Lain' })).toMatchObject({ ok: false, code: 'CONFLICT' });
  });

  it('refuses a submit missing required fields', async () => {
    const result = await saveVisiMisiAction({ intent: 'submit', visiPt: 'Visi PT' });

    expect(result).toMatchObject({ ok: false, code: 'INVALID_INPUT' });
  });

  it('refuses a DTPR and an absent session', async () => {
    getSessionUser.mockResolvedValue(actor('dtpr-vm-save', ['dtpr']));
    expect(await saveVisiMisiAction({ intent: 'draft' })).toMatchObject({ ok: false, code: 'FORBIDDEN' });

    getSessionUser.mockResolvedValue(null);
    expect(await saveVisiMisiAction({ intent: 'draft' })).toMatchObject({ ok: false, code: 'UNAUTHENTICATED' });
  });

  it('refuses a locked period and a missing one', async () => {
    await db.update(lkpsPeriodTable).set({ status: 'locked', lockedAt: new Date() }).where(eq(lkpsPeriodTable.id, periodId));
    expect(await saveVisiMisiAction({ intent: 'draft' })).toMatchObject({ ok: false, code: 'PERIOD_LOCKED' });

    await clearEntryTables();
    expect(await saveVisiMisiAction({ intent: 'draft' })).toMatchObject({ ok: false, code: 'NO_ACTIVE_PERIOD' });
  });
});
