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
import { cpmkTable } from '../../../db/tables/cpmk.table';
import { cpmkMkTable } from '../../../db/tables/cpmk-mk.table';
import { dosenTable } from '../../../db/tables/dosen.table';
import { kurikulumPemetaanTable } from '../../../db/tables/kurikulum-pemetaan.table';
import { lkpsPeriodTable } from '../../../db/tables/lkps-period.table';
import { mataKuliahTable } from '../../../db/tables/mata-kuliah.table';
import { mkDosenTable } from '../../../db/tables/mk-dosen.table';
import { prodiTable } from '../../../db/tables/prodi.table';

const { getSessionUser } = vi.hoisted(() => ({ getSessionUser: vi.fn() }));
vi.mock('../../../auth/get-session-user', () => ({ getSessionUser }));

const { setCpmkMataKuliahAction } = await import('./set-cpmk-mata-kuliah.action');

const db = getTestDb();
let prodiId: string;
let tsYearId: string;
let periodId: string;
let dosenId: string;
let otherDosenId: string;
let cpmkId: string;
let mkOwnId: string;
let mkOtherId: string;

function actor(id: string, roles: SessionUser['roles'], dosenIdOverride: string | null = null): SessionUser {
  return { id, name: `User ${id}`, email: `${id}@test.local`, roles, prodiId, dosenId: dosenIdOverride, mustChangePassword: false };
}

async function mappedIds(): Promise<string[]> {
  const rows = await db.select({ mataKuliahId: cpmkMkTable.mataKuliahId }).from(cpmkMkTable).where(eq(cpmkMkTable.cpmkId, cpmkId));
  return rows.map((row) => row.mataKuliahId);
}

beforeAll(async () => {
  await seedOrganisation(db);
  await seedAcademicYears(db);
  const [prodi] = await db.select({ id: prodiTable.id }).from(prodiTable).limit(1);
  prodiId = prodi!.id;
  const years = await db.select({ id: academicYearTable.id }).from(academicYearTable).orderBy(academicYearTable.label).limit(5);
  tsYearId = years[4]!.id;
  await createTestUserRow({ id: 'adminprodi-scm', email: 'adminprodi-scm@test.local', name: 'Admin Prodi SCM' });
  await createTestUserRow({ id: 'kaprodi-scm', email: 'kaprodi-scm@test.local', name: 'Kaprodi SCM' });
  await createTestUserRow({ id: 'dosen-scm', email: 'dosen-scm@test.local', name: 'Dosen SCM' });
  await createTestUserRow({ id: 'dtpr-scm', email: 'dtpr-scm@test.local', name: 'DTPR SCM' });
});

beforeEach(async () => {
  await db.delete(cpmkMkTable);
  await db.delete(mkDosenTable);
  await db.delete(cpmkTable);
  await db.delete(mataKuliahTable);
  await db.delete(dosenTable);
  await db.delete(cplTable);
  await clearEntryTables();

  const [period] = await db.insert(lkpsPeriodTable).values({ prodiId, tsYearId, status: 'open', createdBy: 'adminprodi-scm' }).returning({ id: lkpsPeriodTable.id });
  periodId = period!.id;

  const [dosen] = await db.insert(dosenTable).values({ prodiId, nidn: 'nidn-scm-1', nama: 'Dosen Sendiri' }).returning({ id: dosenTable.id });
  dosenId = dosen!.id;
  const [other] = await db.insert(dosenTable).values({ prodiId, nidn: 'nidn-scm-2', nama: 'Dosen Lain' }).returning({ id: dosenTable.id });
  otherDosenId = other!.id;

  const [mkOwn] = await db.insert(mataKuliahTable).values({ prodiId, kode: 'MK01', nama: 'Mata Kuliah Sendiri', sks: 3, semester: 1 }).returning({ id: mataKuliahTable.id });
  mkOwnId = mkOwn!.id;
  const [mkOther] = await db.insert(mataKuliahTable).values({ prodiId, kode: 'MK02', nama: 'Mata Kuliah Lain', sks: 3, semester: 2 }).returning({ id: mataKuliahTable.id });
  mkOtherId = mkOther!.id;

  await db.insert(mkDosenTable).values({ mataKuliahId: mkOwnId, dosenId });
  await db.insert(mkDosenTable).values({ mataKuliahId: mkOtherId, dosenId: otherDosenId });

  const [cpl] = await db.insert(cplTable).values({ prodiId, kode: 'CPL-1', deskripsi: 'CPL Uji', sort: 0 }).returning({ id: cplTable.id });
  const [cpmk] = await db.insert(cpmkTable).values({ cplId: cpl!.id, kode: 'CPMK-1', deskripsi: 'CPMK Uji', sort: 0 }).returning({ id: cpmkTable.id });
  cpmkId = cpmk!.id;

  getSessionUser.mockResolvedValue(actor('adminprodi-scm', ['admin_prodi']));
});

afterAll(async () => {
  await db.delete(cpmkMkTable);
  await db.delete(mkDosenTable);
  await db.delete(cpmkTable);
  await db.delete(mataKuliahTable);
  await db.delete(dosenTable);
  await db.delete(cplTable);
  await clearEntryTables();
});

describe('setCpmkMataKuliahAction', () => {
  it('maps a course to a CPMK and touches the shared mapping record', async () => {
    const result = await setCpmkMataKuliahAction({ cpmkId, mataKuliahIds: [mkOwnId] });

    expect(result).toMatchObject({ ok: true, data: { status: 'draft' } });
    expect(await mappedIds()).toEqual([mkOwnId]);
  });

  it('entries.manage_all replaces the full set, including removing another course', async () => {
    await setCpmkMataKuliahAction({ cpmkId, mataKuliahIds: [mkOwnId, mkOtherId] });
    const result = await setCpmkMataKuliahAction({ cpmkId, mataKuliahIds: [mkOtherId] });

    expect(result.ok).toBe(true);
    expect(await mappedIds()).toEqual([mkOtherId]);
  });

  it('a Dosen pengampu may add their own course', async () => {
    getSessionUser.mockResolvedValue(actor('dosen-scm', ['dosen'], dosenId));

    const result = await setCpmkMataKuliahAction({ cpmkId, mataKuliahIds: [mkOwnId] });

    expect(result.ok).toBe(true);
    expect(await mappedIds()).toEqual([mkOwnId]);
  });

  it('a Dosen pengampu may remove their own already-mapped course without touching another course', async () => {
    await db.insert(cpmkMkTable).values([
      { cpmkId, mataKuliahId: mkOwnId },
      { cpmkId, mataKuliahId: mkOtherId },
    ]);
    getSessionUser.mockResolvedValue(actor('dosen-scm', ['dosen'], dosenId));

    const result = await setCpmkMataKuliahAction({ cpmkId, mataKuliahIds: [mkOtherId] });

    expect(result.ok).toBe(true);
    expect(await mappedIds()).toEqual([mkOtherId]);
  });

  it("a Dosen's submission never drops another Dosen's course even if omitted from the request", async () => {
    await db.insert(cpmkMkTable).values({ cpmkId, mataKuliahId: mkOtherId });
    getSessionUser.mockResolvedValue(actor('dosen-scm', ['dosen'], dosenId));

    const result = await setCpmkMataKuliahAction({ cpmkId, mataKuliahIds: [mkOwnId] });

    expect(result.ok).toBe(true);
    expect(new Set(await mappedIds())).toEqual(new Set([mkOwnId, mkOtherId]));
  });

  it('refuses a Dosen adding a course they do not teach, leaving the mapping unchanged', async () => {
    getSessionUser.mockResolvedValue(actor('dosen-scm', ['dosen'], dosenId));

    const result = await setCpmkMataKuliahAction({ cpmkId, mataKuliahIds: [mkOtherId] });

    expect(result).toMatchObject({ ok: false, code: 'FORBIDDEN' });
    expect(await mappedIds()).toEqual([]);
  });

  it('refuses a role with neither entries.manage_all nor curriculum.edit_own', async () => {
    getSessionUser.mockResolvedValue(actor('dtpr-scm', ['dtpr']));

    const result = await setCpmkMataKuliahAction({ cpmkId, mataKuliahIds: [mkOwnId] });

    expect(result).toMatchObject({ ok: false, code: 'FORBIDDEN' });
  });

  it('demotes a verified mapping to submitted when a non-Kaprodi makes a change (PRD §7.2 rule 6)', async () => {
    await setCpmkMataKuliahAction({ cpmkId, mataKuliahIds: [mkOwnId] });
    await db.update(kurikulumPemetaanTable).set({ status: 'verified', verifiedAt: new Date(), verifiedBy: 'kaprodi-scm' }).where(eq(kurikulumPemetaanTable.periodId, periodId));

    const result = await setCpmkMataKuliahAction({ cpmkId, mataKuliahIds: [mkOwnId, mkOtherId] });

    expect(result).toMatchObject({ ok: true, data: { status: 'submitted' } });
  });

  it('throws PERIOD_LOCKED when the period is locked', async () => {
    await db.update(lkpsPeriodTable).set({ status: 'locked', lockedAt: new Date() }).where(eq(lkpsPeriodTable.id, periodId));

    const result = await setCpmkMataKuliahAction({ cpmkId, mataKuliahIds: [mkOwnId] });

    expect(result).toMatchObject({ ok: false, code: 'PERIOD_LOCKED' });
  });
});
