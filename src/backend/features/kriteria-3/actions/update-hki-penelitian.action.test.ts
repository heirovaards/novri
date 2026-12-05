import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type { SessionUser } from '@shared/types/session-user.type';
import { getTestDb } from '../../../../../tests/helpers/get-test-db';
import { clearEntryTables } from '../../../../../tests/helpers/clear-entry-tables';
import { createTestUserRow } from '../../../../../tests/helpers/create-test-user-row';
import { seedAcademicYears } from '../../../db/seed/seed-academic-years';
import { seedOrganisation } from '../../../db/seed/seed-organisation';
import { academicYearTable } from '../../../db/tables/academic-year.table';
import { dosenTable } from '../../../db/tables/dosen.table';
import { hkiTable } from '../../../db/tables/hki.table';
import { lkpsPeriodTable } from '../../../db/tables/lkps-period.table';
import { prodiTable } from '../../../db/tables/prodi.table';

const { getSessionUser } = vi.hoisted(() => ({ getSessionUser: vi.fn() }));
vi.mock('../../../auth/get-session-user', () => ({ getSessionUser }));

const { updateHkiPenelitianAction } = await import('./update-hki-penelitian.action');

const db = getTestDb();
let prodiId: string;
let tsYearId: string;
let ts1YearId: string;
let periodId: string;
let hkiId: string;
let ownDosenId: string;
let otherDosenId: string;

function actor(id: string, roles: SessionUser['roles'], dosenId: string | null = null): SessionUser {
  return { id, name: `User ${id}`, email: `${id}@test.local`, roles, prodiId, dosenId, mustChangePassword: false };
}

async function clearPeriodScopedRows(): Promise<void> {
  await db.delete(hkiTable);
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

  await createTestUserRow({ id: 'adminprodi-hki-upa', email: 'adminprodi-hki-upa@test.local', name: 'Admin Prodi Hki UPA' });
  await createTestUserRow({ id: 'dtpr-hki-upa', email: 'dtpr-hki-upa@test.local', name: 'DTPR Hki UPA' });

  const [own] = await db.insert(dosenTable).values({ prodiId, nidn: '0401019070', nama: 'Dr. Own Hki Update' }).returning({ id: dosenTable.id });
  const [other] = await db.insert(dosenTable).values({ prodiId, nidn: '0401019071', nama: 'Dr. Other Hki Update' }).returning({ id: dosenTable.id });
  ownDosenId = own!.id;
  otherDosenId = other!.id;
});

beforeEach(async () => {
  await clearPeriodScopedRows();
  const [period] = await db.insert(lkpsPeriodTable).values({ prodiId, tsYearId, status: 'open', createdBy: 'adminprodi-hki-upa' }).returning({ id: lkpsPeriodTable.id });
  periodId = period!.id;

  getSessionUser.mockResolvedValue(actor('adminprodi-hki-upa', ['admin_prodi']));

  const [row] = await db
    .insert(hkiTable)
    .values({ prodiId, kind: 'penelitian', judul: 'HKI Awal', dosenId: ownDosenId, academicYearId: ts1YearId, ownerDosenId: ownDosenId, status: 'draft' })
    .returning({ id: hkiTable.id });
  hkiId = row!.id;
});

afterAll(async () => {
  await clearPeriodScopedRows();
  await db.delete(dosenTable);
});

describe('updateHkiPenelitianAction', () => {
  it('requires both id and rowVersion', async () => {
    expect(await updateHkiPenelitianAction({ intent: 'draft', judul: 'X', dosenId: ownDosenId, academicYearId: ts1YearId })).toMatchObject({ ok: false, code: 'INVALID_INPUT' });
    expect(await updateHkiPenelitianAction({ intent: 'draft', id: hkiId, judul: 'X', dosenId: ownDosenId, academicYearId: ts1YearId })).toMatchObject({ ok: false, code: 'INVALID_INPUT' });
  });

  it('updates Judul and re-points Nama DTPR, keeping kind penelitian', async () => {
    const result = await updateHkiPenelitianAction({ intent: 'draft', id: hkiId, rowVersion: 1, judul: 'HKI Diperbarui', dosenId: otherDosenId, academicYearId: tsYearId });

    expect(result).toMatchObject({ ok: true, data: { rowVersion: 2 } });
    const [row] = await db.select().from(hkiTable).where(eq(hkiTable.id, hkiId));
    expect(row).toMatchObject({ kind: 'penelitian', judul: 'HKI Diperbarui', dosenId: otherDosenId, academicYearId: tsYearId, ownerDosenId: otherDosenId });
  });

  it('refuses a stale row version (PRD §7.2 rule 5)', async () => {
    const result = await updateHkiPenelitianAction({ intent: 'draft', id: hkiId, rowVersion: 99, judul: 'Baru', dosenId: ownDosenId, academicYearId: ts1YearId });
    expect(result).toMatchObject({ ok: false, code: 'CONFLICT' });
  });

  it('lets a DTPR update their own entry, and refuses re-pointing it to another Dosen', async () => {
    getSessionUser.mockResolvedValue(actor('dtpr-hki-upa', ['dtpr'], ownDosenId));

    const ownUpdate = await updateHkiPenelitianAction({ intent: 'draft', id: hkiId, rowVersion: 1, judul: 'HKI Milik Sendiri', dosenId: ownDosenId, academicYearId: ts1YearId });
    expect(ownUpdate).toMatchObject({ ok: true });

    const reassign = await updateHkiPenelitianAction({ intent: 'draft', id: hkiId, rowVersion: 2, judul: 'HKI Dialihkan', dosenId: otherDosenId, academicYearId: ts1YearId });
    expect(reassign).toMatchObject({ ok: false, code: 'FORBIDDEN' });
  });

  it('refuses a locked period', async () => {
    await db.update(lkpsPeriodTable).set({ status: 'locked', lockedAt: new Date() }).where(eq(lkpsPeriodTable.id, periodId));
    expect(await updateHkiPenelitianAction({ intent: 'draft', id: hkiId, rowVersion: 1, judul: 'X', dosenId: ownDosenId, academicYearId: ts1YearId })).toMatchObject({ ok: false, code: 'PERIOD_LOCKED' });
  });
});
