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
import { tridharmaDanaTable } from '../../../db/tables/tridharma-dana.table';
import { tridharmaDosenTable } from '../../../db/tables/tridharma-dosen.table';
import { tridharmaMahasiswaTable } from '../../../db/tables/tridharma-mahasiswa.table';
import { tridharmaTable } from '../../../db/tables/tridharma.table';
import { prodiTable } from '../../../db/tables/prodi.table';

const { getSessionUser } = vi.hoisted(() => ({ getSessionUser: vi.fn() }));
vi.mock('../../../auth/get-session-user', () => ({ getSessionUser }));

const { updatePkmAction } = await import('./update-pkm.action');

const db = getTestDb();
let prodiId: string;
let tsYearId: string;
let periodId: string;
let pkmId: string;
let ownDosenId: string;
let otherDosenId: string;

function actor(id: string, roles: SessionUser['roles'], dosenId: string | null = null): SessionUser {
  return { id, name: `User ${id}`, email: `${id}@test.local`, roles, prodiId, dosenId, mustChangePassword: false };
}

async function clearPeriodScopedRows(): Promise<void> {
  await db.delete(diseminasiTable);
  await db.delete(tridharmaDanaTable);
  await db.delete(tridharmaMahasiswaTable);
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

  await createTestUserRow({ id: 'adminprodi-pkm-upa', email: 'adminprodi-pkm-upa@test.local', name: 'Admin Prodi PkM UPA' });
  await createTestUserRow({ id: 'dtpr-pkm-upa', email: 'dtpr-pkm-upa@test.local', name: 'DTPR PkM UPA' });

  const [own] = await db.insert(dosenTable).values({ prodiId, nidn: '0402019040', nama: 'Dr. Own PkM Update' }).returning({ id: dosenTable.id });
  const [other] = await db.insert(dosenTable).values({ prodiId, nidn: '0402019041', nama: 'Dr. Other PkM Update' }).returning({ id: dosenTable.id });
  ownDosenId = own!.id;
  otherDosenId = other!.id;
});

beforeEach(async () => {
  await clearPeriodScopedRows();
  const [period] = await db.insert(lkpsPeriodTable).values({ prodiId, tsYearId, status: 'open', createdBy: 'adminprodi-pkm-upa' }).returning({ id: lkpsPeriodTable.id });
  periodId = period!.id;

  getSessionUser.mockResolvedValue(actor('adminprodi-pkm-upa', ['admin_prodi']));

  const [row] = await db
    .insert(tridharmaTable)
    .values({ prodiId, kind: 'pkm', judul: 'PkM Awal', ownerDosenId: ownDosenId, status: 'draft' })
    .returning({ id: tridharmaTable.id });
  pkmId = row!.id;
  await db.insert(tridharmaDosenTable).values({ tridharmaId: pkmId, dosenId: ownDosenId, peran: 'ketua' });
});

afterAll(async () => {
  await clearPeriodScopedRows();
  await db.delete(dosenTable);
});

describe('updatePkmAction', () => {
  it('requires both id and rowVersion', async () => {
    expect(await updatePkmAction({ intent: 'draft', judul: 'X', ketuaDosenId: ownDosenId })).toMatchObject({ ok: false, code: 'INVALID_INPUT' });
    expect(await updatePkmAction({ intent: 'draft', id: pkmId, judul: 'X', ketuaDosenId: ownDosenId })).toMatchObject({ ok: false, code: 'INVALID_INPUT' });
  });

  it('updates Judul and re-points Ketua, leaving the old Ketua row replaced', async () => {
    const result = await updatePkmAction({ intent: 'draft', id: pkmId, rowVersion: 1, judul: 'PkM Diperbarui', ketuaDosenId: otherDosenId });

    expect(result).toMatchObject({ ok: true, data: { rowVersion: 2 } });
    const [row] = await db.select().from(tridharmaTable).where(eq(tridharmaTable.id, pkmId));
    expect(row).toMatchObject({ judul: 'PkM Diperbarui', ownerDosenId: otherDosenId });

    const ketuaRows = await db.select().from(tridharmaDosenTable).where(eq(tridharmaDosenTable.tridharmaId, pkmId));
    expect(ketuaRows).toHaveLength(1);
    expect(ketuaRows[0]).toMatchObject({ dosenId: otherDosenId, peran: 'ketua' });
  });

  it("cascades a Ketua change to every linked Diseminasi row's owner (PRD §8.30)", async () => {
    const [diseminasi] = await db.insert(diseminasiTable).values({ prodiId, tridharmaId: pkmId, academicYearId: tsYearId, ownerDosenId: ownDosenId, status: 'draft' }).returning({ id: diseminasiTable.id });

    const result = await updatePkmAction({ intent: 'draft', id: pkmId, rowVersion: 1, judul: 'PkM Awal', ketuaDosenId: otherDosenId });
    expect(result).toMatchObject({ ok: true });

    const [row] = await db.select().from(diseminasiTable).where(eq(diseminasiTable.id, diseminasi!.id));
    expect(row).toMatchObject({ ownerDosenId: otherDosenId });
  });

  it('refuses a stale row version (PRD §7.2 rule 5)', async () => {
    const result = await updatePkmAction({ intent: 'draft', id: pkmId, rowVersion: 99, judul: 'Baru', ketuaDosenId: ownDosenId });
    expect(result).toMatchObject({ ok: false, code: 'CONFLICT' });
  });

  it('lets a DTPR update their own entry, and refuses re-pointing it to another Dosen', async () => {
    getSessionUser.mockResolvedValue(actor('dtpr-pkm-upa', ['dtpr'], ownDosenId));

    const ownUpdate = await updatePkmAction({ intent: 'draft', id: pkmId, rowVersion: 1, judul: 'PkM Milik Sendiri', ketuaDosenId: ownDosenId });
    expect(ownUpdate).toMatchObject({ ok: true });

    const reassign = await updatePkmAction({ intent: 'draft', id: pkmId, rowVersion: 2, judul: 'PkM Dialihkan', ketuaDosenId: otherDosenId });
    expect(reassign).toMatchObject({ ok: false, code: 'FORBIDDEN' });
  });

  it('refuses a locked period', async () => {
    await db.update(lkpsPeriodTable).set({ status: 'locked', lockedAt: new Date() }).where(eq(lkpsPeriodTable.id, periodId));
    expect(await updatePkmAction({ intent: 'draft', id: pkmId, rowVersion: 1, judul: 'X', ketuaDosenId: ownDosenId })).toMatchObject({ ok: false, code: 'PERIOD_LOCKED' });
  });
});
