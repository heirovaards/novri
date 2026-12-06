import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type { SessionUser } from '@shared/types/session-user.type';
import { getTestDb } from '../../../../../tests/helpers/get-test-db';
import { clearEntryTables } from '../../../../../tests/helpers/clear-entry-tables';
import { createTestUserRow } from '../../../../../tests/helpers/create-test-user-row';
import { seedOrganisation } from '../../../db/seed/seed-organisation';
import { seedAcademicYears } from '../../../db/seed/seed-academic-years';
import { academicYearTable } from '../../../db/tables/academic-year.table';
import { dosenTable } from '../../../db/tables/dosen.table';
import { lkpsPeriodTable } from '../../../db/tables/lkps-period.table';
import { pengembanganDtprTable } from '../../../db/tables/pengembangan-dtpr.table';
import { prodiTable } from '../../../db/tables/prodi.table';

const { getSessionUser } = vi.hoisted(() => ({ getSessionUser: vi.fn() }));
vi.mock('../../../auth/get-session-user', () => ({ getSessionUser }));

const { getNotificationCountsQuery } = await import('./get-notification-counts.query');

const db = getTestDb();
let prodiId: string;
let tsYearId: string;
let dosenId: string;

function actor(id: string, roles: SessionUser['roles'], dosenIdValue: string | null): SessionUser {
  return { id, name: `User ${id}`, email: `${id}@test.local`, roles, prodiId, dosenId: dosenIdValue, mustChangePassword: false };
}

async function clearAll(): Promise<void> {
  await db.delete(pengembanganDtprTable);
  await db.delete(dosenTable);
  await clearEntryTables();
}

beforeAll(async () => {
  await seedOrganisation(db);
  await seedAcademicYears(db);
  const [prodi] = await db.select({ id: prodiTable.id }).from(prodiTable).limit(1);
  prodiId = prodi!.id;
  await createTestUserRow({ id: 'kaprodi-notif', email: 'kaprodi-notif@test.local', name: 'Kaprodi Notif' });
  await createTestUserRow({ id: 'dtpr-notif', email: 'dtpr-notif@test.local', name: 'DTPR Notif' });

  const [tsYear] = await db.select().from(academicYearTable).where(eq(academicYearTable.startYear, 2025)).limit(1);
  tsYearId = tsYear!.id;
});

beforeEach(async () => {
  await clearAll();
  await db.insert(lkpsPeriodTable).values({ prodiId, tsYearId, status: 'open', createdBy: 'kaprodi-notif' });
  const [dosen] = await db.insert(dosenTable).values({ prodiId, nidn: '1000000401', nama: '[Dosen Notif 1]' }).returning({ id: dosenTable.id });
  dosenId = dosen!.id;
});

afterAll(clearAll);

describe('getNotificationCountsQuery', () => {
  it('counts every submitted entry for a Kaprodi, linking to /verifikasi', async () => {
    await db.insert(pengembanganDtprTable).values({ prodiId, ownerDosenId: dosenId, dosenId, academicYearId: tsYearId, status: 'submitted' });
    await db.insert(pengembanganDtprTable).values({ prodiId, ownerDosenId: dosenId, dosenId, academicYearId: tsYearId, status: 'draft' });
    getSessionUser.mockResolvedValue(actor('kaprodi-notif', ['kaprodi'], null));

    expect(await getNotificationCountsQuery()).toEqual({ count: 1, href: '/verifikasi' });
  });

  it('counts only this DTPR’s own returned entries, linking to the dashboard', async () => {
    const [otherDosen] = await db.insert(dosenTable).values({ prodiId, nidn: '1000000402', nama: '[Dosen Notif 2]' }).returning({ id: dosenTable.id });
    await db.insert(pengembanganDtprTable).values({ prodiId, ownerDosenId: otherDosen!.id, dosenId: otherDosen!.id, academicYearId: tsYearId, status: 'returned' });
    await db.insert(pengembanganDtprTable).values({ prodiId, ownerDosenId: dosenId, dosenId, academicYearId: tsYearId, status: 'returned' });
    getSessionUser.mockResolvedValue(actor('dtpr-notif', ['dtpr'], dosenId));

    expect(await getNotificationCountsQuery()).toEqual({ count: 1, href: '/dashboard#tugas-saya' });
  });

  it('counts 0 for a user with no linked Dosen', async () => {
    getSessionUser.mockResolvedValue(actor('kaprodi-notif', ['admin_prodi'], null));

    expect(await getNotificationCountsQuery()).toEqual({ count: 0, href: '/dashboard#tugas-saya' });
  });

  it('counts 0 with no active period', async () => {
    await clearEntryTables();
    getSessionUser.mockResolvedValue(actor('kaprodi-notif', ['kaprodi'], null));

    expect(await getNotificationCountsQuery()).toEqual({ count: 0, href: '/dashboard' });
  });
});
