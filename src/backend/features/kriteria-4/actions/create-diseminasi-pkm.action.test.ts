import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type { SessionUser } from '@shared/types/session-user.type';
import { getTestDb } from '../../../../../tests/helpers/get-test-db';
import { clearEntryTables } from '../../../../../tests/helpers/clear-entry-tables';
import { createTestUserRow } from '../../../../../tests/helpers/create-test-user-row';
import { seedAcademicYears } from '../../../db/seed/seed-academic-years';
import { seedOrganisation } from '../../../db/seed/seed-organisation';
import { academicYearTable } from '../../../db/tables/academic-year.table';
import { diseminasiTable } from '../../../db/tables/diseminasi.table';
import { dosenTable } from '../../../db/tables/dosen.table';
import { lkpsPeriodTable } from '../../../db/tables/lkps-period.table';
import { tridharmaDosenTable } from '../../../db/tables/tridharma-dosen.table';
import { tridharmaTable } from '../../../db/tables/tridharma.table';
import { prodiTable } from '../../../db/tables/prodi.table';

const { getSessionUser } = vi.hoisted(() => ({ getSessionUser: vi.fn() }));
vi.mock('../../../auth/get-session-user', () => ({ getSessionUser }));

const { createDiseminasiPkmAction } = await import('./create-diseminasi-pkm.action');

const db = getTestDb();
let prodiId: string;
let tsYearId: string;
let periodId: string;
let ketuaDosenId: string;
let otherDosenId: string;
let pkmWithKetuaId: string;
let danglingPkmId: string;

function actor(id: string, roles: SessionUser['roles'], dosenId: string | null = null): SessionUser {
  return { id, name: `User ${id}`, email: `${id}@test.local`, roles, prodiId, dosenId, mustChangePassword: false };
}

async function clearPeriodScopedRows(): Promise<void> {
  await db.delete(diseminasiTable);
  await db.delete(tridharmaDosenTable);
  await db.delete(tridharmaTable);
  await clearEntryTables();
}

beforeAll(async () => {
  await seedOrganisation(db);
  await seedAcademicYears(db);
  const [prodi] = await db.select({ id: prodiTable.id }).from(prodiTable).limit(1);
  prodiId = prodi!.id;
  const [ts] = await db.select({ id: academicYearTable.id }).from(academicYearTable).where(eq(academicYearTable.startYear, 2025)).limit(1);
  tsYearId = ts!.id;

  await createTestUserRow({ id: 'kaprodi-dis-cda', email: 'kaprodi-dis-cda@test.local', name: 'Kaprodi Diseminasi CDA' });
  await createTestUserRow({ id: 'adminprodi-dis-cda', email: 'adminprodi-dis-cda@test.local', name: 'Admin Prodi Diseminasi CDA' });
  await createTestUserRow({ id: 'dtpr-dis-cda', email: 'dtpr-dis-cda@test.local', name: 'DTPR Diseminasi CDA' });
  await createTestUserRow({ id: 'dtpr-other-dis-cda', email: 'dtpr-other-dis-cda@test.local', name: 'DTPR Other Diseminasi CDA' });
  await createTestUserRow({ id: 'dosen-only-dis-cda', email: 'dosen-only-dis-cda@test.local', name: 'Test dosen-only-dis-cda' });

  const [ketua] = await db.insert(dosenTable).values({ prodiId, nidn: '0403019050', nama: 'Dr. Ketua Diseminasi' }).returning({ id: dosenTable.id });
  const [other] = await db.insert(dosenTable).values({ prodiId, nidn: '0403019051', nama: 'Dr. Lain Diseminasi' }).returning({ id: dosenTable.id });
  ketuaDosenId = ketua!.id;
  otherDosenId = other!.id;
});

beforeEach(async () => {
  await clearPeriodScopedRows();
  const [period] = await db.insert(lkpsPeriodTable).values({ prodiId, tsYearId, status: 'open', createdBy: 'adminprodi-dis-cda' }).returning({ id: lkpsPeriodTable.id });
  periodId = period!.id;

  const [pkm] = await db.insert(tridharmaTable).values({ prodiId, kind: 'pkm', judul: 'PkM Desa Binaan', ownerDosenId: ketuaDosenId, status: 'verified' }).returning({ id: tridharmaTable.id });
  pkmWithKetuaId = pkm!.id;
  await db.insert(tridharmaDosenTable).values({ tridharmaId: pkmWithKetuaId, dosenId: ketuaDosenId, peran: 'ketua' });

  const [dangling] = await db.insert(tridharmaTable).values({ prodiId, kind: 'pkm', judul: 'PkM Tanpa Ketua', ownerDosenId: null, status: 'draft' }).returning({ id: tridharmaTable.id });
  danglingPkmId = dangling!.id;

  getSessionUser.mockResolvedValue(actor('adminprodi-dis-cda', ['admin_prodi']));
});

afterAll(async () => {
  await clearPeriodScopedRows();
  await db.delete(dosenTable);
});

describe('createDiseminasiPkmAction', () => {
  it("resolves the owner to the linked PkM's current Ketua, never from the caller", async () => {
    const result = await createDiseminasiPkmAction({ intent: 'draft', tridharmaId: pkmWithKetuaId, academicYearId: tsYearId });

    expect(result).toMatchObject({ ok: true, data: { status: 'draft' } });
    const [row] = await db.select().from(diseminasiTable);
    expect(row).toMatchObject({ tridharmaId: pkmWithKetuaId, ownerDosenId: ketuaDosenId });
  });

  it('throws NOT_FOUND for a PkM with no Ketua row (dangling tridharmaId)', async () => {
    const result = await createDiseminasiPkmAction({ intent: 'draft', tridharmaId: danglingPkmId, academicYearId: tsYearId });

    expect(result).toMatchObject({ ok: false, code: 'NOT_FOUND' });
    const rows = await db.select().from(diseminasiTable);
    expect(rows).toHaveLength(0);
  });

  it('lets a DTPR create a Diseminasi for a PkM they lead', async () => {
    getSessionUser.mockResolvedValue(actor('dtpr-dis-cda', ['dtpr'], ketuaDosenId));

    const result = await createDiseminasiPkmAction({ intent: 'draft', tridharmaId: pkmWithKetuaId, academicYearId: tsYearId });
    expect(result).toMatchObject({ ok: true });
  });

  it('lets a DTPR add Diseminasi to a PkM they do not lead', async () => {
    getSessionUser.mockResolvedValue(actor('dtpr-other-dis-cda', ['dtpr'], otherDosenId));

    const result = await createDiseminasiPkmAction({ intent: 'draft', tridharmaId: pkmWithKetuaId, academicYearId: tsYearId });
    expect(result).toMatchObject({ ok: true });
  });

  it('submits once Diseminasi Hasil PkM and Link Bukti are present', async () => {
    getSessionUser.mockResolvedValue(actor('kaprodi-dis-cda', ['kaprodi']));

    const result = await createDiseminasiPkmAction({ intent: 'submit', tridharmaId: pkmWithKetuaId, academicYearId: tsYearId, lingkup: 'N', buktiFileIds: [] });
    expect(result).toMatchObject({ ok: false, code: 'VALIDATION_FAILED' });
    if (result.ok) return;
    expect(result.violations).toContainEqual(expect.objectContaining({ ruleId: 'V-02', severity: 'error' }));
  });

  it('allows every signed-in role and refuses an absent session', async () => {
    getSessionUser.mockResolvedValue(actor('dosen-only-dis-cda', ['dosen']));
    expect(await createDiseminasiPkmAction({ intent: 'draft', tridharmaId: pkmWithKetuaId, academicYearId: tsYearId })).toMatchObject({ ok: true });

    getSessionUser.mockResolvedValue(null);
    expect(await createDiseminasiPkmAction({ intent: 'draft', tridharmaId: pkmWithKetuaId, academicYearId: tsYearId })).toMatchObject({ ok: false, code: 'UNAUTHENTICATED' });
  });

  it('refuses a locked period', async () => {
    await db.update(lkpsPeriodTable).set({ status: 'locked', lockedAt: new Date() }).where(eq(lkpsPeriodTable.id, periodId));
    expect(await createDiseminasiPkmAction({ intent: 'draft', tridharmaId: pkmWithKetuaId, academicYearId: tsYearId })).toMatchObject({ ok: false, code: 'PERIOD_LOCKED' });
  });
});
