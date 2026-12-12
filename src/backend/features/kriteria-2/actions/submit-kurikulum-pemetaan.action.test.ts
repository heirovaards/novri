import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type { SessionUser } from '@shared/types/session-user.type';
import { getTestDb } from '../../../../../tests/helpers/get-test-db';
import { clearEntryTables } from '../../../../../tests/helpers/clear-entry-tables';
import { createTestUserRow } from '../../../../../tests/helpers/create-test-user-row';
import { seedOrganisation } from '../../../db/seed/seed-organisation';
import { seedAcademicYears } from '../../../db/seed/seed-academic-years';
import { academicYearTable } from '../../../db/tables/academic-year.table';
import { kurikulumPemetaanTable } from '../../../db/tables/kurikulum-pemetaan.table';
import { lkpsPeriodTable } from '../../../db/tables/lkps-period.table';
import { mataKuliahTable } from '../../../db/tables/mata-kuliah.table';
import { prodiTable } from '../../../db/tables/prodi.table';

const { getSessionUser } = vi.hoisted(() => ({ getSessionUser: vi.fn() }));
vi.mock('../../../auth/get-session-user', () => ({ getSessionUser }));

const { submitKurikulumPemetaanAction } = await import('./submit-kurikulum-pemetaan.action');

const db = getTestDb();
let prodiId: string;
let tsYearId: string;
let periodId: string;

function actor(id: string, roles: SessionUser['roles']): SessionUser {
  return { id, name: `User ${id}`, email: `${id}@test.local`, roles, prodiId: 'unused', dosenId: null, mustChangePassword: false };
}

async function insertKurikulumPemetaan(status: 'draft' | 'verified' = 'draft'): Promise<string> {
  const [row] = await db.insert(kurikulumPemetaanTable).values({ prodiId, periodId, status }).returning({ id: kurikulumPemetaanTable.id });
  return row!.id;
}

beforeAll(async () => {
  await seedOrganisation(db);
  await seedAcademicYears(db);
  const [prodi] = await db.select({ id: prodiTable.id }).from(prodiTable).limit(1);
  prodiId = prodi!.id;
  const years = await db.select({ id: academicYearTable.id }).from(academicYearTable).orderBy(academicYearTable.label).limit(5);
  tsYearId = years[4]!.id;
  await createTestUserRow({ id: 'kaprodi-skp', email: 'kaprodi-skp@test.local', name: 'Kaprodi SKP' });
  await createTestUserRow({ id: 'adminprodi-skp', email: 'adminprodi-skp@test.local', name: 'Admin Prodi SKP' });
  await createTestUserRow({ id: 'dosen-skp', email: 'dosen-skp@test.local', name: 'Test dosen-skp' });
});

beforeEach(async () => {
  await db.delete(mataKuliahTable);
  await clearEntryTables();
  const [period] = await db.insert(lkpsPeriodTable).values({ prodiId, tsYearId, status: 'open', createdBy: 'kaprodi-skp' }).returning({ id: lkpsPeriodTable.id });
  periodId = period!.id;
  getSessionUser.mockResolvedValue(actor('adminprodi-skp', ['admin_prodi']));
});

afterAll(async () => {
  await db.delete(mataKuliahTable);
  await clearEntryTables();
});

describe('submitKurikulumPemetaanAction', () => {
  it('submits a draft mapping without the caller passing an entityType', async () => {
    const id = await insertKurikulumPemetaan('draft');

    const result = await submitKurikulumPemetaanAction({ id, rowVersion: 1 });

    expect(result).toMatchObject({ ok: true, data: { id, status: 'submitted' } });
  });

  it('lands a Kaprodi submit on verified (D-12)', async () => {
    const id = await insertKurikulumPemetaan('draft');
    getSessionUser.mockResolvedValue(actor('kaprodi-skp', ['kaprodi']));

    const result = await submitKurikulumPemetaanAction({ id, rowVersion: 1 });

    expect(result).toMatchObject({ ok: true, data: { status: 'verified' } });
  });

  it('requires a note for V-23 before submitting an incomplete mapping', async () => {
    await db.insert(mataKuliahTable).values({ prodiId, kode: 'MK01', nama: 'MK', sks: 3, semester: 1 });
    const id = await insertKurikulumPemetaan('draft');

    const blocked = await submitKurikulumPemetaanAction({ id, rowVersion: 1 });
    expect(blocked).toMatchObject({ ok: false, code: 'WARNING_NOTE_REQUIRED' });

    const withNote = await submitKurikulumPemetaanAction({ id, rowVersion: 1, warningNotes: { 'V-23': 'Akan dilengkapi semester depan.' } });
    expect(withNote).toMatchObject({ ok: true, data: { status: 'submitted' } });
    const [row] = await db.select().from(kurikulumPemetaanTable).where(eq(kurikulumPemetaanTable.id, id));
    expect(row?.warningNotes).toEqual({ 'V-23': 'Akan dilengkapi semester depan.' });
  });

  it('submits with a stale row version, because the stored one is what counts (R-01)', async () => {
    const id = await insertKurikulumPemetaan('draft');
    // Two cell writes since the page was rendered: the row is at version 3, the client still
    // believes 1. That used to be answered with CONFLICT — about the caller's own change.
    await db.update(kurikulumPemetaanTable).set({ rowVersion: 3 }).where(eq(kurikulumPemetaanTable.id, id));

    const result = await submitKurikulumPemetaanAction({ id, rowVersion: 1 });

    expect(result).toMatchObject({ ok: true, data: { id, status: 'submitted', rowVersion: 4 } });
  });

  it('still reports a missing row as NOT_FOUND rather than reading a version for it', async () => {
    const result = await submitKurikulumPemetaanAction({ id: '00000000-0000-4000-8000-000000000000', rowVersion: 1 });

    expect(result).toMatchObject({ ok: false, code: 'NOT_FOUND' });
  });

  it('allows a Dosen too under PRD §5 D-21', async () => {
    const id = await insertKurikulumPemetaan('draft');
    getSessionUser.mockResolvedValue(actor('dosen-skp', ['dosen']));

    expect(await submitKurikulumPemetaanAction({ id, rowVersion: 1 })).toMatchObject({ ok: true });
  });
});
