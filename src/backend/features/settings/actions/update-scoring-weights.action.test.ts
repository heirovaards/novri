import { and, eq } from 'drizzle-orm';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { defaultScoringWeights } from '@shared/constants/default-scoring-weights';
import type { SessionUser } from '@shared/types/session-user.type';
import { createTestUserRow } from '../../../../../tests/helpers/create-test-user-row';
import { getTestDb } from '../../../../../tests/helpers/get-test-db';
import { seedOrganisation } from '../../../db/seed/seed-organisation';
import { prodiSettingTable } from '../../../db/tables/prodi-setting.table';
import { prodiTable } from '../../../db/tables/prodi.table';

const { getSessionUser } = vi.hoisted(() => ({ getSessionUser: vi.fn() }));
vi.mock('../../../auth/get-session-user', () => ({ getSessionUser }));

const { updateScoringWeightsAction } = await import('./update-scoring-weights.action');
const { getScoringWeightsQuery } = await import('../queries/get-scoring-weights.query');

const db = getTestDb();
let prodiId: string;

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

async function clearWeights(): Promise<void> {
  await db.delete(prodiSettingTable).where(eq(prodiSettingTable.key, 'accreditation_scoring_weights'));
}

beforeAll(async () => {
  await seedOrganisation(db);
  const [prodi] = await db.select({ id: prodiTable.id }).from(prodiTable).limit(1);
  prodiId = prodi!.id;
  await createTestUserRow({ id: 'kaprodi-sw', email: 'kaprodi-sw@test.local', name: 'Kaprodi SW' });
  await createTestUserRow({ id: 'dosen-sw', email: 'dosen-sw@test.local', name: 'Dosen SW' });
});

beforeEach(async () => {
  await clearWeights();
  getSessionUser.mockResolvedValue(actor('kaprodi-sw', ['kaprodi']));
});

afterAll(clearWeights);

describe('updateScoringWeightsAction & getScoringWeightsQuery', () => {
  it('returns default weights before Kaprodi saves custom values', async () => {
    expect(await getScoringWeightsQuery()).toEqual(defaultScoringWeights);
  });

  it('persists valid weights summing to 100% and reads them back', async () => {
    const custom = { k1: 10, k2: 35, k3: 20, k4: 15, k5: 12, k6: 8 };
    const result = await updateScoringWeightsAction(custom);
    expect(result.ok).toBe(true);

    const [row] = await db
      .select()
      .from(prodiSettingTable)
      .where(and(eq(prodiSettingTable.prodiId, prodiId), eq(prodiSettingTable.key, 'accreditation_scoring_weights')))
      .limit(1);

    expect(row?.value).toEqual(custom);
    expect(row?.updatedBy).toBe('kaprodi-sw');
    expect(await getScoringWeightsQuery()).toEqual(custom);
  });

  it('rejects weights that do not sum to 100%', async () => {
    const result = await updateScoringWeightsAction({ k1: 10, k2: 20, k3: 20, k4: 15, k5: 12, k6: 8 });
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.code).toBe('INVALID_INPUT');
    }
  });

  it('rejects non-kaprodi callers with FORBIDDEN', async () => {
    getSessionUser.mockResolvedValue(actor('dosen-sw', ['dosen']));
    const result = await updateScoringWeightsAction(defaultScoringWeights);
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.code).toBe('FORBIDDEN');
    }
  });
});
