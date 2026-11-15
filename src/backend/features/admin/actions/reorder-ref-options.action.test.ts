import { eq } from 'drizzle-orm';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { SessionUser } from '@shared/types/session-user.type';
import { getTestDb } from '../../../../../tests/helpers/get-test-db';
import { createTestUserRow } from '../../../../../tests/helpers/create-test-user-row';
import { refOptionTable } from '../../../db/tables/ref-option.table';

const { getSessionUser } = vi.hoisted(() => ({ getSessionUser: vi.fn() }));
vi.mock('../../../auth/get-session-user', () => ({ getSessionUser }));

const { createRefOptionAction } = await import('./create-ref-option.action');
const { reorderRefOptionsAction } = await import('./reorder-ref-options.action');
const { setRefOptionActiveAction } = await import('./set-ref-option-active.action');
const { listRefOptionsForFormQuery } = await import('../../master/queries/list-ref-options-for-form.query');

const db = getTestDb();

function kaprodi(id: string): SessionUser {
  return { id, name: 'Test Kaprodi', email: `${id}@test.local`, roles: ['kaprodi'], prodiId: 'unused', dosenId: null, mustChangePassword: false };
}

describe('reorder-ref-options and set-ref-option-active', () => {
  const type = 'jenis_mitra';

  beforeEach(async () => {
    const actorId = await createTestUserRow();
    getSessionUser.mockResolvedValue(kaprodi(actorId));
    await db.delete(refOptionTable).where(eq(refOptionTable.type, type));
  });

  it('persists a new sort order', async () => {
    const a = await createRefOptionAction({ type, label: 'Opsi A' });
    const b = await createRefOptionAction({ type, label: 'Opsi B' });
    const c = await createRefOptionAction({ type, label: 'Opsi C' });
    if (!a.ok || !b.ok || !c.ok) throw new Error('setup failed');

    const reordered = await reorderRefOptionsAction({ type, orderedIds: [c.data.id, a.data.id, b.data.id] });
    expect(reordered.ok).toBe(true);

    const rows = await db.select({ id: refOptionTable.id, sort: refOptionTable.sort }).from(refOptionTable).where(eq(refOptionTable.type, type)).orderBy(refOptionTable.sort);
    expect(rows.map((row) => row.id)).toEqual([c.data.id, a.data.id, b.data.id]);
  });

  it('hides a deactivated option from listRefOptionsForFormQuery unless its id is passed in includeIds', async () => {
    const created = await createRefOptionAction({ type, label: 'Opsi Dipakai' });
    if (!created.ok) throw new Error('setup failed');

    const deactivated = await setRefOptionActiveAction({ id: created.data.id, active: false });
    expect(deactivated.ok).toBe(true);

    const withoutInclude = await listRefOptionsForFormQuery(type);
    expect(withoutInclude.find((option) => option.id === created.data.id)).toBeUndefined();

    const withInclude = await listRefOptionsForFormQuery(type, [created.data.id]);
    expect(withInclude.find((option) => option.id === created.data.id)).toMatchObject({ id: created.data.id, active: false });
  });
});
