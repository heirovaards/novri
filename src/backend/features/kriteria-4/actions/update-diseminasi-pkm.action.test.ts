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

const { updateDiseminasiPkmAction } = await import('./update-diseminasi-pkm.action');

const db = getTestDb();
let prodiId: string;
let tsYearId: string;
let ts1YearId: string;
let periodId: string;
let ketuaDosenId: string;
let newKetuaDosenId: string;
let firstPkmId: string;
let secondPkmId: string;
let danglingPkmId: string;
let diseminasiId: string;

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
  const [ts1] = await db.select({ id: academicYearTable.id }).from(academicYearTable).where(eq(academicYearTable.startYear, 2024)).limit(1);
  ts1YearId = ts1!.id;

  await createTestUserRow({ id: 'adminprodi-dis-upa', email: 'adminprodi-dis-upa@test.local', name: 'Admin Prodi Diseminasi UPA' });

  const [ketua] = await db.insert(dosenTable).values({ prodiId, nidn: '0403019060', nama: 'Dr. Ketua Diseminasi Upd' }).returning({ id: dosenTable.id });
  const [newKetua] = await db.insert(dosenTable).values({ prodiId, nidn: '0403019061', nama: 'Dr. Ketua Baru Diseminasi' }).returning({ id: dosenTable.id });
  ketuaDosenId = ketua!.id;
  newKetuaDosenId = newKetua!.id;
});

beforeEach(async () => {
  await clearPeriodScopedRows();
  const [period] = await db.insert(lkpsPeriodTable).values({ prodiId, tsYearId, status: 'open', createdBy: 'adminprodi-dis-upa' }).returning({ id: lkpsPeriodTable.id });
  periodId = period!.id;

  const [first] = await db.insert(tridharmaTable).values({ prodiId, kind: 'pkm', judul: 'PkM Pertama', ownerDosenId: ketuaDosenId, status: 'verified' }).returning({ id: tridharmaTable.id });
  firstPkmId = first!.id;
  await db.insert(tridharmaDosenTable).values({ tridharmaId: firstPkmId, dosenId: ketuaDosenId, peran: 'ketua' });

  const [second] = await db.insert(tridharmaTable).values({ prodiId, kind: 'pkm', judul: 'PkM Kedua', ownerDosenId: newKetuaDosenId, status: 'verified' }).returning({ id: tridharmaTable.id });
  secondPkmId = second!.id;
  await db.insert(tridharmaDosenTable).values({ tridharmaId: secondPkmId, dosenId: newKetuaDosenId, peran: 'ketua' });

  const [dangling] = await db.insert(tridharmaTable).values({ prodiId, kind: 'pkm', judul: 'PkM Tanpa Ketua', ownerDosenId: null, status: 'draft' }).returning({ id: tridharmaTable.id });
  danglingPkmId = dangling!.id;

  getSessionUser.mockResolvedValue(actor('adminprodi-dis-upa', ['admin_prodi']));

  const [diseminasi] = await db.insert(diseminasiTable).values({ prodiId, tridharmaId: firstPkmId, academicYearId: tsYearId, ownerDosenId: ketuaDosenId, status: 'draft' }).returning({ id: diseminasiTable.id });
  diseminasiId = diseminasi!.id;
});

afterAll(async () => {
  await clearPeriodScopedRows();
  await db.delete(dosenTable);
});

describe('updateDiseminasiPkmAction', () => {
  it('requires both id and rowVersion', async () => {
    expect(await updateDiseminasiPkmAction({ intent: 'draft', tridharmaId: firstPkmId, academicYearId: tsYearId })).toMatchObject({ ok: false, code: 'INVALID_INPUT' });
    expect(await updateDiseminasiPkmAction({ intent: 'draft', id: diseminasiId, tridharmaId: firstPkmId, academicYearId: tsYearId })).toMatchObject({ ok: false, code: 'INVALID_INPUT' });
  });

  it('re-resolves the owner when the picked PkM changes, moving to the other PkM’s own Ketua', async () => {
    const result = await updateDiseminasiPkmAction({ intent: 'draft', id: diseminasiId, rowVersion: 1, tridharmaId: secondPkmId, academicYearId: ts1YearId });

    expect(result).toMatchObject({ ok: true });
    const [row] = await db.select().from(diseminasiTable).where(eq(diseminasiTable.id, diseminasiId));
    expect(row).toMatchObject({ tridharmaId: secondPkmId, academicYearId: ts1YearId, ownerDosenId: newKetuaDosenId });
  });

  it('throws NOT_FOUND when re-pointed at a PkM with no Ketua row', async () => {
    const result = await updateDiseminasiPkmAction({ intent: 'draft', id: diseminasiId, rowVersion: 1, tridharmaId: danglingPkmId, academicYearId: tsYearId });

    expect(result).toMatchObject({ ok: false, code: 'NOT_FOUND' });
  });

  it('refuses a stale row version (PRD §7.2 rule 5)', async () => {
    const result = await updateDiseminasiPkmAction({ intent: 'draft', id: diseminasiId, rowVersion: 99, tridharmaId: firstPkmId, academicYearId: tsYearId });
    expect(result).toMatchObject({ ok: false, code: 'CONFLICT' });
  });

  it('refuses a locked period', async () => {
    await db.update(lkpsPeriodTable).set({ status: 'locked', lockedAt: new Date() }).where(eq(lkpsPeriodTable.id, periodId));
    expect(await updateDiseminasiPkmAction({ intent: 'draft', id: diseminasiId, rowVersion: 1, tridharmaId: firstPkmId, academicYearId: tsYearId })).toMatchObject({ ok: false, code: 'PERIOD_LOCKED' });
  });
});
