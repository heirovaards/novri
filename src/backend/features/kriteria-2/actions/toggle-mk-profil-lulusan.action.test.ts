import { and, eq } from 'drizzle-orm';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type { SessionUser } from '@shared/types/session-user.type';
import { getTestDb } from '../../../../../tests/helpers/get-test-db';
import { clearEntryTables } from '../../../../../tests/helpers/clear-entry-tables';
import { createTestUserRow } from '../../../../../tests/helpers/create-test-user-row';
import { seedOrganisation } from '../../../db/seed/seed-organisation';
import { seedAcademicYears } from '../../../db/seed/seed-academic-years';
import { academicYearTable } from '../../../db/tables/academic-year.table';
import { dosenTable } from '../../../db/tables/dosen.table';
import { kurikulumPemetaanTable } from '../../../db/tables/kurikulum-pemetaan.table';
import { lkpsPeriodTable } from '../../../db/tables/lkps-period.table';
import { mataKuliahTable } from '../../../db/tables/mata-kuliah.table';
import { mkDosenTable } from '../../../db/tables/mk-dosen.table';
import { mkPlTable } from '../../../db/tables/mk-pl.table';
import { profilLulusanTable } from '../../../db/tables/profil-lulusan.table';
import { prodiTable } from '../../../db/tables/prodi.table';

const { getSessionUser } = vi.hoisted(() => ({ getSessionUser: vi.fn() }));
vi.mock('../../../auth/get-session-user', () => ({ getSessionUser }));

const { toggleMkProfilLulusanAction } = await import('./toggle-mk-profil-lulusan.action');

const db = getTestDb();
let prodiId: string;
let tsYearId: string;
let mataKuliahId: string;
let otherMataKuliahId: string;
let profilLulusanId: string;
let dosenId: string;

function actor(id: string, roles: SessionUser['roles'], dosenIdOverride: string | null = null): SessionUser {
  return { id, name: `User ${id}`, email: `${id}@test.local`, roles, prodiId, dosenId: dosenIdOverride, mustChangePassword: false };
}

beforeAll(async () => {
  await seedOrganisation(db);
  await seedAcademicYears(db);
  const [prodi] = await db.select({ id: prodiTable.id }).from(prodiTable).limit(1);
  prodiId = prodi!.id;
  const years = await db.select({ id: academicYearTable.id }).from(academicYearTable).orderBy(academicYearTable.label).limit(5);
  tsYearId = years[4]!.id;
  await createTestUserRow({ id: 'adminprodi-toggle', email: 'adminprodi-toggle@test.local', name: 'Admin Prodi' });
  await createTestUserRow({ id: 'dosen-toggle', email: 'dosen-toggle@test.local', name: 'Dosen' });
  await createTestUserRow({ id: 'dtpr-toggle', email: 'dtpr-toggle@test.local', name: 'Test dtpr-toggle' });
});

beforeEach(async () => {
  await db.delete(mkPlTable);
  await db.delete(mkDosenTable);
  await db.delete(mataKuliahTable);
  await db.delete(profilLulusanTable);
  await db.delete(dosenTable);
  await clearEntryTables();

  await db.insert(lkpsPeriodTable).values({ prodiId, tsYearId, status: 'open', createdBy: 'adminprodi-toggle' });

  const [mk] = await db.insert(mataKuliahTable).values({ prodiId, kode: 'MK01', nama: 'Mata Kuliah Uji', sks: 3, semester: 1 }).returning({ id: mataKuliahTable.id });
  mataKuliahId = mk!.id;
  const [other] = await db.insert(mataKuliahTable).values({ prodiId, kode: 'MK02', nama: 'Mata Kuliah Lain', sks: 3, semester: 1 }).returning({ id: mataKuliahTable.id });
  otherMataKuliahId = other!.id;
  const [pl] = await db.insert(profilLulusanTable).values({ prodiId, kode: 'PL1', deskripsi: 'Profil Uji', sort: 1 }).returning({ id: profilLulusanTable.id });
  profilLulusanId = pl!.id;
  const [dosen] = await db.insert(dosenTable).values({ prodiId, nidn: 'nidn-toggle', nama: 'Dosen Uji' }).returning({ id: dosenTable.id });
  dosenId = dosen!.id;
  await db.insert(mkDosenTable).values({ mataKuliahId, dosenId });

  getSessionUser.mockResolvedValue(actor('adminprodi-toggle', ['admin_prodi']));
});

afterAll(async () => {
  await db.delete(mkPlTable);
  await db.delete(mkDosenTable);
  await db.delete(mataKuliahTable);
  await db.delete(profilLulusanTable);
  await db.delete(dosenTable);
  await clearEntryTables();
});

async function isMapped(): Promise<boolean> {
  const [row] = await db.select().from(mkPlTable).where(and(eq(mkPlTable.mataKuliahId, mataKuliahId), eq(mkPlTable.profilLulusanId, profilLulusanId)));
  return Boolean(row);
}

describe('toggleMkProfilLulusanAction', () => {
  it('maps a cell and touches the shared kurikulum_pemetaan record', async () => {
    const result = await toggleMkProfilLulusanAction({ mataKuliahId, profilLulusanId, mapped: true });

    expect(result).toMatchObject({ ok: true, data: { mapped: true } });
    expect(await isMapped()).toBe(true);
    const [row] = await db.select().from(kurikulumPemetaanTable).where(eq(kurikulumPemetaanTable.prodiId, prodiId));
    expect(row).toMatchObject({ status: 'draft' });
  });

  it('unmaps a cell', async () => {
    await db.insert(mkPlTable).values({ mataKuliahId, profilLulusanId });

    const result = await toggleMkProfilLulusanAction({ mataKuliahId, profilLulusanId, mapped: false });

    expect(result).toMatchObject({ ok: true, data: { mapped: false } });
    expect(await isMapped()).toBe(false);
  });

  it('is idempotent when mapping an already-mapped cell', async () => {
    await toggleMkProfilLulusanAction({ mataKuliahId, profilLulusanId, mapped: true });

    await expect(toggleMkProfilLulusanAction({ mataKuliahId, profilLulusanId, mapped: true })).resolves.toMatchObject({ ok: true });
    expect(await isMapped()).toBe(true);
  });

  it('allows a Dosen pengampu of the course', async () => {
    getSessionUser.mockResolvedValue(actor('dosen-toggle', ['dosen'], dosenId));

    const result = await toggleMkProfilLulusanAction({ mataKuliahId, profilLulusanId, mapped: true });

    expect(result).toMatchObject({ ok: true });
    expect(await isMapped()).toBe(true);
  });

  it('lets a Dosen toggle a course they do not teach (D-21 removed per-owner filtering)', async () => {
    getSessionUser.mockResolvedValue(actor('dosen-toggle', ['dosen'], dosenId));

    const result = await toggleMkProfilLulusanAction({ mataKuliahId: otherMataKuliahId, profilLulusanId, mapped: true });

    expect(result).toMatchObject({ ok: true });
  });

  it('allows a DTPR, who now holds entries.manage_all', async () => {
    getSessionUser.mockResolvedValue(actor('dtpr-toggle', ['dtpr']));

    const result = await toggleMkProfilLulusanAction({ mataKuliahId, profilLulusanId, mapped: true });

    expect(result).toMatchObject({ ok: true });
  });

  it('refuses a toggle while the period is locked', async () => {
    await db.update(lkpsPeriodTable).set({ status: 'locked', lockedAt: new Date() }).where(eq(lkpsPeriodTable.prodiId, prodiId));

    const result = await toggleMkProfilLulusanAction({ mataKuliahId, profilLulusanId, mapped: true });

    expect(result).toMatchObject({ ok: false, code: 'PERIOD_LOCKED' });
  });

  it('rejects invalid input', async () => {
    const result = await toggleMkProfilLulusanAction({ mataKuliahId: 'not-a-uuid', profilLulusanId, mapped: true });

    expect(result).toMatchObject({ ok: false });
  });
});
