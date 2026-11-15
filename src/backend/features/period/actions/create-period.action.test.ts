import { and, eq } from 'drizzle-orm';
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type { SessionUser } from '@shared/types/session-user.type';
import { getTestDb } from '../../../../../tests/helpers/get-test-db';
import { createTestUserRow } from '../../../../../tests/helpers/create-test-user-row';
import { seedOrganisation } from '../../../db/seed/seed-organisation';
import { seedAcademicYears } from '../../../db/seed/seed-academic-years';
import { prodiTable } from '../../../db/tables/prodi.table';
import { academicYearTable } from '../../../db/tables/academic-year.table';
import { lkpsPeriodTable } from '../../../db/tables/lkps-period.table';

const { getSessionUser } = vi.hoisted(() => ({ getSessionUser: vi.fn() }));
vi.mock('../../../auth/get-session-user', () => ({ getSessionUser }));

const { createPeriodAction } = await import('./create-period.action');
const { assertPeriodOpen } = await import('../lib/assert-period-open');

const db = getTestDb();

function actor(id: string, roles: SessionUser['roles']): SessionUser {
  return { id, name: 'Test Actor', email: `${id}@test.local`, roles, prodiId: 'unused', dosenId: null, mustChangePassword: false };
}

async function yearId(startYear: number): Promise<string> {
  const [row] = await db.select({ id: academicYearTable.id }).from(academicYearTable).where(eq(academicYearTable.startYear, startYear)).limit(1);
  return row!.id;
}

describe('createPeriodAction', () => {
  let prodiId: string;

  beforeAll(async () => {
    await seedOrganisation(db);
    await seedAcademicYears(db);
    const [prodi] = await db.select({ id: prodiTable.id }).from(prodiTable).where(eq(prodiTable.kode, 'SI')).limit(1);
    prodiId = prodi!.id;
  });

  beforeEach(async () => {
    // Each test wants a clean slate: lock any period left open by an earlier test in this file.
    await db
      .update(lkpsPeriodTable)
      .set({ status: 'locked', lockedAt: new Date() })
      .where(and(eq(lkpsPeriodTable.prodiId, prodiId), eq(lkpsPeriodTable.status, 'open')));
  });

  it('creates a period on the happy path', async () => {
    const kaprodiId = await createTestUserRow();
    getSessionUser.mockResolvedValue(actor(kaprodiId, ['kaprodi']));

    const result = await createPeriodAction({ tsYearId: await yearId(2030) });

    expect(result.ok).toBe(true);
    if (!result.ok) throw new Error('expected ok');
    const [row] = await db.select().from(lkpsPeriodTable).where(eq(lkpsPeriodTable.id, result.data.id)).limit(1);
    expect(row?.status).toBe('open');
    expect(row?.prodiId).toBe(prodiId);
  });

  it('rejects a second open period for the same prodi', async () => {
    const kaprodiId = await createTestUserRow();
    getSessionUser.mockResolvedValue(actor(kaprodiId, ['kaprodi']));

    const first = await createPeriodAction({ tsYearId: await yearId(2031) });
    expect(first.ok).toBe(true);
    const second = await createPeriodAction({ tsYearId: await yearId(2032) });

    expect(second.ok).toBe(false);
    if (second.ok) throw new Error('expected failure');
    expect(second.code).toBe('CONFLICT');
  });

  it('rejects a duplicate TS year for the same prodi', async () => {
    const kaprodiId = await createTestUserRow();
    getSessionUser.mockResolvedValue(actor(kaprodiId, ['kaprodi']));
    const duplicateYear = await yearId(2033);

    const first = await createPeriodAction({ tsYearId: duplicateYear });
    expect(first.ok).toBe(true);
    await db.update(lkpsPeriodTable).set({ status: 'locked', lockedAt: new Date() }).where(eq(lkpsPeriodTable.prodiId, prodiId));

    const second = await createPeriodAction({ tsYearId: duplicateYear });

    expect(second.ok).toBe(false);
    if (second.ok) throw new Error('expected failure');
    expect(second.code).toBe('CONFLICT');
  });

  it('rejects a non-Kaprodi actor', async () => {
    const adminProdiId = await createTestUserRow();
    getSessionUser.mockResolvedValue(actor(adminProdiId, ['admin_prodi']));

    const result = await createPeriodAction({ tsYearId: await yearId(2034) });

    expect(result.ok).toBe(false);
    if (result.ok) throw new Error('expected failure');
    expect(result.code).toBe('FORBIDDEN');
  });

  it('assertPeriodOpen throws NO_ACTIVE_PERIOD when no period exists, and PERIOD_LOCKED when the only one is locked', async () => {
    const isolatedProdiId = crypto.randomUUID();
    // No prodi row needed: assertPeriodOpen only ever queries lkps_period by prodiId, never joins prodi.
    await expect(assertPeriodOpen(db, isolatedProdiId)).rejects.toMatchObject({ code: 'NO_ACTIVE_PERIOD' });

    const kaprodiId = await createTestUserRow();
    getSessionUser.mockResolvedValue(actor(kaprodiId, ['kaprodi']));
    const created = await createPeriodAction({ tsYearId: await yearId(2035) });
    expect(created.ok).toBe(true);
    await db.update(lkpsPeriodTable).set({ status: 'locked', lockedAt: new Date() }).where(eq(lkpsPeriodTable.prodiId, prodiId));

    await expect(assertPeriodOpen(db, prodiId)).rejects.toMatchObject({ code: 'PERIOD_LOCKED' });
  });
});
