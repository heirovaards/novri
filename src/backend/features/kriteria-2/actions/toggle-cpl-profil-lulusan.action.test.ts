import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type { SessionUser } from '@shared/types/session-user.type';
import { getTestDb } from '../../../../../tests/helpers/get-test-db';
import { clearEntryTables } from '../../../../../tests/helpers/clear-entry-tables';
import { createTestUserRow } from '../../../../../tests/helpers/create-test-user-row';
import { seedOrganisation } from '../../../db/seed/seed-organisation';
import { seedAcademicYears } from '../../../db/seed/seed-academic-years';
import { academicYearTable } from '../../../db/tables/academic-year.table';
import { cplTable } from '../../../db/tables/cpl.table';
import { cplPlTable } from '../../../db/tables/cpl-pl.table';
import { kurikulumPemetaanTable } from '../../../db/tables/kurikulum-pemetaan.table';
import { lkpsPeriodTable } from '../../../db/tables/lkps-period.table';
import { prodiTable } from '../../../db/tables/prodi.table';
import { profilLulusanTable } from '../../../db/tables/profil-lulusan.table';

const { getSessionUser } = vi.hoisted(() => ({ getSessionUser: vi.fn() }));
vi.mock('../../../auth/get-session-user', () => ({ getSessionUser }));

const { toggleCplProfilLulusanAction } = await import('./toggle-cpl-profil-lulusan.action');

const db = getTestDb();
let prodiId: string;
let tsYearId: string;
let periodId: string;
let cplId: string;
let profilLulusanId: string;

function actor(id: string, roles: SessionUser['roles']): SessionUser {
  return { id, name: `User ${id}`, email: `${id}@test.local`, roles, prodiId, dosenId: null, mustChangePassword: false };
}

async function clearScoped(): Promise<void> {
  await db.delete(cplPlTable);
  await db.delete(cplTable);
  await db.delete(profilLulusanTable);
  await clearEntryTables();
}

beforeAll(async () => {
  await seedOrganisation(db);
  await seedAcademicYears(db);
  const [prodi] = await db.select({ id: prodiTable.id }).from(prodiTable).limit(1);
  prodiId = prodi!.id;
  const years = await db.select({ id: academicYearTable.id }).from(academicYearTable).orderBy(academicYearTable.label).limit(5);
  tsYearId = years[4]!.id;
  await createTestUserRow({ id: 'adminprodi-tcplpl', email: 'adminprodi-tcplpl@test.local', name: 'Admin Prodi TCPLPL' });
  await createTestUserRow({ id: 'kaprodi-tcplpl', email: 'kaprodi-tcplpl@test.local', name: 'Kaprodi TCPLPL' });
  await createTestUserRow({ id: 'dosen-tcplpl', email: 'dosen-tcplpl@test.local', name: 'Dosen TCPLPL' });
});

beforeEach(async () => {
  await clearScoped();
  const [period] = await db.insert(lkpsPeriodTable).values({ prodiId, tsYearId, status: 'open', createdBy: 'adminprodi-tcplpl' }).returning({ id: lkpsPeriodTable.id });
  periodId = period!.id;

  const [cpl] = await db.insert(cplTable).values({ prodiId, kode: 'CPL1', deskripsi: 'Pertama', sort: 0 }).returning({ id: cplTable.id });
  cplId = cpl!.id;
  const [pl] = await db.insert(profilLulusanTable).values({ prodiId, kode: 'PL1', deskripsi: 'Pertama', sort: 0 }).returning({ id: profilLulusanTable.id });
  profilLulusanId = pl!.id;

  getSessionUser.mockResolvedValue(actor('adminprodi-tcplpl', ['admin_prodi']));
});

afterAll(clearScoped);

describe('toggleCplProfilLulusanAction', () => {
  it('maps a CPL to a PL and touches the shared record into draft', async () => {
    const result = await toggleCplProfilLulusanAction({ cplId, profilLulusanId, checked: true });

    expect(result).toMatchObject({ ok: true, data: { checked: true } });
    const [row] = await db.select().from(cplPlTable).where(eq(cplPlTable.cplId, cplId));
    expect(row).toMatchObject({ cplId, profilLulusanId });
    const [kp] = await db.select().from(kurikulumPemetaanTable).where(eq(kurikulumPemetaanTable.periodId, periodId));
    expect(kp).toMatchObject({ status: 'draft' });
  });

  it('is idempotent when the pair is already mapped', async () => {
    await toggleCplProfilLulusanAction({ cplId, profilLulusanId, checked: true });
    const second = await toggleCplProfilLulusanAction({ cplId, profilLulusanId, checked: true });

    expect(second).toMatchObject({ ok: true, data: { checked: true } });
    expect(await db.select().from(cplPlTable)).toHaveLength(1);
  });

  it('unmaps a CPL from a PL', async () => {
    await db.insert(cplPlTable).values({ cplId, profilLulusanId });

    const result = await toggleCplProfilLulusanAction({ cplId, profilLulusanId, checked: false });

    expect(result).toMatchObject({ ok: true, data: { checked: false } });
    expect(await db.select().from(cplPlTable)).toHaveLength(0);
  });

  it('demotes an already-verified record to submitted when a non-Kaprodi toggles a cell', async () => {
    await db.insert(kurikulumPemetaanTable).values({ periodId, prodiId, status: 'verified', verifiedAt: new Date(), verifiedBy: 'kaprodi-tcplpl' });

    await toggleCplProfilLulusanAction({ cplId, profilLulusanId, checked: true });

    const [kp] = await db.select().from(kurikulumPemetaanTable).where(eq(kurikulumPemetaanTable.periodId, periodId));
    expect(kp).toMatchObject({ status: 'submitted' });
  });

  it('refuses a Dosen (PRD §8.15: entries.manage_all only, no curriculum.edit_own access)', async () => {
    getSessionUser.mockResolvedValue(actor('dosen-tcplpl', ['dosen']));

    const result = await toggleCplProfilLulusanAction({ cplId, profilLulusanId, checked: true });
    expect(result).toMatchObject({ ok: false, code: 'FORBIDDEN' });
    expect(await db.select().from(cplPlTable)).toHaveLength(0);
  });

  it('throws PERIOD_LOCKED when the period is locked', async () => {
    await db.update(lkpsPeriodTable).set({ status: 'locked', lockedAt: new Date() }).where(eq(lkpsPeriodTable.id, periodId));

    const result = await toggleCplProfilLulusanAction({ cplId, profilLulusanId, checked: true });
    expect(result).toMatchObject({ ok: false, code: 'PERIOD_LOCKED' });
  });
});
