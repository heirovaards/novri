import { eq } from 'drizzle-orm';
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type { SessionUser } from '@shared/types/session-user.type';
import { getTestDb } from '../../../../../tests/helpers/get-test-db';
import { createTestUserRow } from '../../../../../tests/helpers/create-test-user-row';
import { seedOrganisation } from '../../../db/seed/seed-organisation';
import { seedAcademicYears } from '../../../db/seed/seed-academic-years';
import { prodiTable } from '../../../db/tables/prodi.table';
import { dosenTable } from '../../../db/tables/dosen.table';

const { getSessionUser } = vi.hoisted(() => ({ getSessionUser: vi.fn() }));
vi.mock('../../../auth/get-session-user', () => ({ getSessionUser }));

const { createDosenAction } = await import('./create-dosen.action');
const { updateDosenAction } = await import('./update-dosen.action');
const { archiveMasterRecordAction } = await import('./archive-master-record.action');
const { searchDosenOptionsQuery } = await import('../queries/search-dosen-options.query');
const { getDosenQuery } = await import('../queries/get-dosen.query');

const db = getTestDb();

function actor(id: string): SessionUser {
  return { id, name: 'Test Admin Prodi', email: `${id}@test.local`, roles: ['admin_prodi'], prodiId: 'unused', dosenId: null, mustChangePassword: false };
}

describe('createDosenAction / updateDosenAction / archive', () => {
  beforeAll(async () => {
    await seedOrganisation(db);
    await seedAcademicYears(db);
  });

  beforeEach(async () => {
    const [prodi] = await db.select({ id: prodiTable.id }).from(prodiTable).where(eq(prodiTable.kode, 'SI')).limit(1);
    await db.delete(dosenTable).where(eq(dosenTable.prodiId, prodi!.id));
  });

  it('creates a Dosen and rejects a duplicate NIDN with a field error', async () => {
    const userId = await createTestUserRow();
    getSessionUser.mockResolvedValue(actor(userId));

    const created = await createDosenAction({ nidn: '19800101001', nama: 'Dr. Contoh', yearStatuses: [] });
    expect(created.ok).toBe(true);

    const duplicate = await createDosenAction({ nidn: '19800101001', nama: 'Dr. Contoh Lain', yearStatuses: [] });
    expect(duplicate.ok).toBe(false);
    if (duplicate.ok) throw new Error('expected failure');
    expect(duplicate.fieldErrors?.nidn).toContain('19800101001 sudah digunakan.');
  });

  it('allows updating a Dosen while keeping its own NIDN, but rejects reusing another Dosen NIDN', async () => {
    const userId = await createTestUserRow();
    getSessionUser.mockResolvedValue(actor(userId));

    const a = await createDosenAction({ nidn: '19800101002', nama: 'Dosen A', yearStatuses: [] });
    const b = await createDosenAction({ nidn: '19800101003', nama: 'Dosen B', yearStatuses: [] });
    if (!a.ok || !b.ok) throw new Error('setup failed');

    const sameNidn = await updateDosenAction({ id: a.data.id, nidn: '19800101002', nama: 'Dosen A Diubah', yearStatuses: [] });
    expect(sameNidn.ok).toBe(true);

    const conflict = await updateDosenAction({ id: a.data.id, nidn: '19800101003', nama: 'Dosen A', yearStatuses: [] });
    expect(conflict.ok).toBe(false);
  });

  it('hides an archived Dosen from search options but keeps it readable by id', async () => {
    const userId = await createTestUserRow();
    getSessionUser.mockResolvedValue(actor(userId));

    const created = await createDosenAction({ nidn: '19800101004', nama: 'Dosen Arsip', yearStatuses: [] });
    if (!created.ok) throw new Error('setup failed');

    const beforeArchive = await searchDosenOptionsQuery('Dosen Arsip');
    expect(beforeArchive.some((option) => option.id === created.data.id)).toBe(true);

    const archived = await archiveMasterRecordAction({ master: 'dosen', id: created.data.id, archived: true });
    expect(archived.ok).toBe(true);

    const afterArchive = await searchDosenOptionsQuery('Dosen Arsip');
    expect(afterArchive.some((option) => option.id === created.data.id)).toBe(false);

    const detail = await getDosenQuery(created.data.id);
    expect(detail?.active).toBe(false);
    expect(detail?.nama).toBe('Dosen Arsip');
  });
});
