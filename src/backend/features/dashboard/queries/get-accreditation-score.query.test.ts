import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type { SessionUser } from '@shared/types/session-user.type';
import { clearEntryTables } from '../../../../../tests/helpers/clear-entry-tables';
import { createTestUserRow } from '../../../../../tests/helpers/create-test-user-row';
import { getTestDb } from '../../../../../tests/helpers/get-test-db';
import { seedAcademicYears } from '../../../db/seed/seed-academic-years';
import { seedOrganisation } from '../../../db/seed/seed-organisation';
import { academicYearTable } from '../../../db/tables/academic-year.table';
import { dosenTable } from '../../../db/tables/dosen.table';
import { dosenYearTable } from '../../../db/tables/dosen-year.table';
import { ewmpTable } from '../../../db/tables/ewmp.table';
import { lkpsPeriodTable } from '../../../db/tables/lkps-period.table';
import { prodiSettingTable } from '../../../db/tables/prodi-setting.table';
import { prodiTable } from '../../../db/tables/prodi.table';
import { visiMisiTable } from '../../../db/tables/visi-misi.table';

const { getSessionUser } = vi.hoisted(() => ({ getSessionUser: vi.fn() }));
vi.mock('../../../auth/get-session-user', () => ({ getSessionUser }));

const { getAccreditationScoreQuery } = await import('./get-accreditation-score.query');

const db = getTestDb();
let prodiId: string;
let tsYearId: string;

function actor(id: string, roles: SessionUser['roles']): SessionUser {
  return {
    id,
    name: `User ${id}`,
    email: `${id}@test.local`,
    roles,
    prodiId,
    dosenId: null,
    mustChangePassword: false,
  };
}

async function cleanUp(): Promise<void> {
  await db.delete(prodiSettingTable).where(eq(prodiSettingTable.key, 'accreditation_scoring_weights'));
  await db.delete(dosenYearTable);
  await clearEntryTables();
  await db.delete(dosenTable);
}

beforeAll(async () => {
  await seedOrganisation(db);
  await seedAcademicYears(db);
  const [prodi] = await db.select({ id: prodiTable.id }).from(prodiTable).limit(1);
  prodiId = prodi!.id;
  await createTestUserRow({ id: 'kaprodi-asq', email: 'kaprodi-asq@test.local', name: 'Kaprodi ASQ' });
  await createTestUserRow({ id: 'dosen-asq', email: 'dosen-asq@test.local', name: 'Dosen ASQ' });

  const [tsYear] = await db.select().from(academicYearTable).where(eq(academicYearTable.startYear, 2025)).limit(1);
  tsYearId = tsYear!.id;
});

beforeEach(async () => {
  await cleanUp();
  getSessionUser.mockResolvedValue(actor('kaprodi-asq', ['kaprodi']));
});

afterAll(cleanUp);

describe('getAccreditationScoreQuery', () => {
  it('returns null when no active period exists', async () => {
    expect(await getAccreditationScoreQuery()).toBeNull();
  });

  it('computes a 6-criterion score from verified data and custom prodi_setting weights', async () => {
    const [period] = await db
      .insert(lkpsPeriodTable)
      .values({ prodiId, tsYearId, status: 'open', createdBy: 'kaprodi-asq' })
      .returning();

    const [dosen] = await db
      .insert(dosenTable)
      .values({ prodiId, nidn: '2000000101', nama: '[Dosen Skor 1]' })
      .returning({ id: dosenTable.id });
    await db.insert(dosenYearTable).values({ dosenId: dosen!.id, academicYearId: tsYearId, isDtpr: true });
    await db.insert(ewmpTable).values({
      prodiId,
      dosenId: dosen!.id,
      academicYearId: tsYearId,
      status: 'verified',
      sksPsSendiri: '10',
      sksPenelitian: '4',
    });
    await db.insert(visiMisiTable).values({
      prodiId,
      periodId: period!.id,
      status: 'verified',
      visiPt: 'Visi PT',
      visiUpps: 'Visi UPPS',
      visiKeilmuanPs: 'Visi Keilmuan PS',
      misiPt: 'Misi PT',
      misiUpps: 'Misi UPPS',
    });

    const defaultResult = await getAccreditationScoreQuery();
    expect(defaultResult).not.toBeNull();
    expect(defaultResult!.usingDefaultWeights).toBe(true);
    expect(defaultResult!.criteria).toHaveLength(6);
    expect(defaultResult!.criteria.find((c) => c.criterion === 6)?.score).toBe(4);
    expect(defaultResult!.totalScore).toBeGreaterThan(0);

    await db.insert(prodiSettingTable).values({
      prodiId,
      key: 'accreditation_scoring_weights',
      value: { k1: 10, k2: 20, k3: 20, k4: 10, k5: 10, k6: 30 },
      updatedBy: 'kaprodi-asq',
    });

    const customResult = await getAccreditationScoreQuery();
    expect(customResult!.usingDefaultWeights).toBe(false);
    expect(customResult!.criteria.find((c) => c.criterion === 6)?.weight).toBe(30);
    expect(customResult!.criteria.find((c) => c.criterion === 6)?.weightedScore).toBe(120);
  });

  it('allows dosen (dashboard.full) and rejects callers without dashboard.full', async () => {
    getSessionUser.mockResolvedValue(actor('dosen-asq', ['dosen']));
    expect(await getAccreditationScoreQuery()).toBeNull();

    getSessionUser.mockResolvedValue(actor('dosen-asq', []));
    await expect(getAccreditationScoreQuery()).rejects.toThrow();
  });
});
