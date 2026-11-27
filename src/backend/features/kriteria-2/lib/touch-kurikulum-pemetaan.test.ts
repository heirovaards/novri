import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { SessionUser } from '@shared/types/session-user.type';
import { getTestDb } from '../../../../../tests/helpers/get-test-db';
import { clearEntryTables } from '../../../../../tests/helpers/clear-entry-tables';
import { createTestUserRow } from '../../../../../tests/helpers/create-test-user-row';
import { seedOrganisation } from '../../../db/seed/seed-organisation';
import { seedAcademicYears } from '../../../db/seed/seed-academic-years';
import { academicYearTable } from '../../../db/tables/academic-year.table';
import { kurikulumPemetaanTable } from '../../../db/tables/kurikulum-pemetaan.table';
import { lkpsPeriodTable } from '../../../db/tables/lkps-period.table';
import { prodiTable } from '../../../db/tables/prodi.table';
import { touchKurikulumPemetaan } from './touch-kurikulum-pemetaan';

const db = getTestDb();
let prodiId: string;
let tsYearId: string;
let periodId: string;

function actor(roles: SessionUser['roles']): SessionUser {
  return { id: 'kaprodi-touch', name: 'User', email: 'touch@test.local', roles, prodiId, dosenId: null, mustChangePassword: false };
}

beforeAll(async () => {
  await seedOrganisation(db);
  await seedAcademicYears(db);
  const [prodi] = await db.select({ id: prodiTable.id }).from(prodiTable).limit(1);
  prodiId = prodi!.id;
  const years = await db.select({ id: academicYearTable.id }).from(academicYearTable).orderBy(academicYearTable.label).limit(5);
  tsYearId = years[4]!.id;
  await createTestUserRow({ id: 'kaprodi-touch', email: 'touch@test.local', name: 'User' });
});

beforeEach(async () => {
  await clearEntryTables();
  const [period] = await db.insert(lkpsPeriodTable).values({ prodiId, tsYearId, status: 'open', createdBy: 'kaprodi-touch' }).returning({ id: lkpsPeriodTable.id });
  periodId = period!.id;
});

afterAll(clearEntryTables);

describe('touchKurikulumPemetaan', () => {
  it('creates a draft row for the period when none exists yet', async () => {
    const result = await db.transaction((tx) => touchKurikulumPemetaan(tx, actor(['admin_prodi'])));

    expect(result.status).toBe('draft');
    expect(result.rowVersion).toBe(1);
    const [row] = await db.select().from(kurikulumPemetaanTable).where(eq(kurikulumPemetaanTable.periodId, periodId));
    expect(row).toMatchObject({ periodId, prodiId, status: 'draft' });
  });

  it('keeps a draft row draft and bumps its version on a second touch', async () => {
    await db.transaction((tx) => touchKurikulumPemetaan(tx, actor(['admin_prodi'])));
    const second = await db.transaction((tx) => touchKurikulumPemetaan(tx, actor(['admin_prodi'])));

    expect(second.status).toBe('draft');
    expect(second.rowVersion).toBe(2);
    expect(await db.select().from(kurikulumPemetaanTable)).toHaveLength(1);
  });

  it('brings a returned mapping back to draft', async () => {
    await db.transaction((tx) => touchKurikulumPemetaan(tx, actor(['admin_prodi'])));
    await db.update(kurikulumPemetaanTable).set({ status: 'returned', returnNote: 'Lengkapi pemetaan CPL.' }).where(eq(kurikulumPemetaanTable.periodId, periodId));

    const result = await db.transaction((tx) => touchKurikulumPemetaan(tx, actor(['admin_prodi'])));
    expect(result.status).toBe('draft');
  });

  it('keeps a submitted mapping submitted', async () => {
    await db.transaction((tx) => touchKurikulumPemetaan(tx, actor(['admin_prodi'])));
    await db.update(kurikulumPemetaanTable).set({ status: 'submitted' }).where(eq(kurikulumPemetaanTable.periodId, periodId));

    const result = await db.transaction((tx) => touchKurikulumPemetaan(tx, actor(['admin_prodi'])));
    expect(result.status).toBe('submitted');
  });

  it('sends a verified mapping back to submitted when touched by a non-Kaprodi, clearing its verification', async () => {
    await db.transaction((tx) => touchKurikulumPemetaan(tx, actor(['admin_prodi'])));
    await db
      .update(kurikulumPemetaanTable)
      .set({ status: 'verified', selfVerified: false, verifiedAt: new Date(), verifiedBy: 'kaprodi-touch' })
      .where(eq(kurikulumPemetaanTable.periodId, periodId));

    const result = await db.transaction((tx) => touchKurikulumPemetaan(tx, actor(['admin_prodi'])));

    expect(result.status).toBe('submitted');
    const [row] = await db.select().from(kurikulumPemetaanTable).where(eq(kurikulumPemetaanTable.periodId, periodId));
    expect(row).toMatchObject({ verifiedAt: null, verifiedBy: null });
  });

  it('keeps a verified mapping verified when touched by Kaprodi, preserving the existing self-verified flag', async () => {
    await db.transaction((tx) => touchKurikulumPemetaan(tx, actor(['kaprodi'])));
    await db
      .update(kurikulumPemetaanTable)
      .set({ status: 'verified', selfVerified: false, verifiedAt: new Date(), verifiedBy: 'kaprodi-touch' })
      .where(eq(kurikulumPemetaanTable.periodId, periodId));

    const result = await db.transaction((tx) => touchKurikulumPemetaan(tx, actor(['kaprodi'])));

    expect(result.status).toBe('verified');
    const [row] = await db.select().from(kurikulumPemetaanTable).where(eq(kurikulumPemetaanTable.periodId, periodId));
    expect(row!.selfVerified).toBe(false);
  });

  it('throws PERIOD_LOCKED when the period is locked', async () => {
    await db.update(lkpsPeriodTable).set({ status: 'locked', lockedAt: new Date() }).where(eq(lkpsPeriodTable.id, periodId));

    await expect(db.transaction((tx) => touchKurikulumPemetaan(tx, actor(['admin_prodi'])))).rejects.toMatchObject({ code: 'PERIOD_LOCKED' });
  });
});
