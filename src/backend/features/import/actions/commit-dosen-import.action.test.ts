import { eq, inArray } from 'drizzle-orm';
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type { SessionUser } from '@shared/types/session-user.type';
import type { ImportRowResult } from '@shared/types/import-preview.type';
import { getTestDb } from '../../../../../tests/helpers/get-test-db';
import { createTestUserRow } from '../../../../../tests/helpers/create-test-user-row';
import { seedOrganisation } from '../../../db/seed/seed-organisation';
import { seedAcademicYears } from '../../../db/seed/seed-academic-years';
import { prodiTable } from '../../../db/tables/prodi.table';
import { dosenTable } from '../../../db/tables/dosen.table';
import { dosenYearTable } from '../../../db/tables/dosen-year.table';
import { importJobTable } from '../../../db/tables/import-job.table';
import { auditLogTable } from '../../../db/tables/audit-log.table';

const { getSessionUser } = vi.hoisted(() => ({ getSessionUser: vi.fn() }));
vi.mock('../../../auth/get-session-user', () => ({ getSessionUser }));

const { commitDosenImportAction } = await import('./commit-dosen-import.action');
const { saveImportJob } = await import('../lib/save-import-job');

const db = getTestDb();

function actor(id: string): SessionUser {
  return { id, name: 'Test Admin Prodi', email: `${id}@test.local`, roles: ['admin_prodi'], prodiId: 'unused', dosenId: null, mustChangePassword: false };
}

function row(rowNumber: number, nidn: string, outcome: ImportRowResult['outcome']): { row: number; raw: Record<string, string>; result: ImportRowResult } {
  const data = { nidn, nama: `Dosen ${nidn}`, pendidikanTerakhir: null, jabatanFungsional: null, isDtpr: false, jabatanStrukturalLabel: null };
  return { row: rowNumber, raw: { NIDN: nidn, Nama: data.nama }, result: { row: rowNumber, outcome, data, issues: [] } };
}

describe('commitDosenImportAction', () => {
  let prodiId: string;

  beforeAll(async () => {
    await seedOrganisation(db);
    await seedAcademicYears(db);
    const [prodi] = await db.select({ id: prodiTable.id }).from(prodiTable).where(eq(prodiTable.kode, 'SI')).limit(1);
    prodiId = prodi!.id;
  });

  beforeEach(async () => {
    const existingDosen = await db.select({ id: dosenTable.id }).from(dosenTable).where(eq(dosenTable.prodiId, prodiId));
    if (existingDosen.length > 0) {
      await db.delete(dosenYearTable).where(
        inArray(
          dosenYearTable.dosenId,
          existingDosen.map((row) => row.id),
        ),
      );
    }
    await db.delete(dosenTable).where(eq(dosenTable.prodiId, prodiId));
    await db.delete(importJobTable).where(eq(importJobTable.prodiId, prodiId));
  });

  it('inserts valid rows, skips error rows, and logs an import audit event with counts', async () => {
    const userId = await createTestUserRow();
    getSessionUser.mockResolvedValue(actor(userId));

    const { id: jobId } = await saveImportJob({
      prodiId,
      createdBy: userId,
      entity: 'dosen',
      headers: ['NIDN', 'Nama'],
      rows: [row(2, '19810101001', 'valid'), row(3, '19810101002', 'valid'), { ...row(4, '', 'error'), result: { row: 4, outcome: 'error', issues: [{ column: 'NIDN', value: '', message: 'NIDN wajib diisi.' }] } }],
    });

    const result = await commitDosenImportAction({ jobId, updateExisting: false });
    expect(result.ok).toBe(true);
    if (!result.ok) throw new Error('expected ok');
    expect(result.data).toEqual({ inserted: 2, updated: 0, skipped: 1 });

    const rows = await db.select().from(dosenTable).where(eq(dosenTable.prodiId, prodiId));
    expect(rows).toHaveLength(2);

    const [auditEvent] = await db.select().from(auditLogTable).where(eq(auditLogTable.action, 'import')).orderBy(auditLogTable.at).limit(1);
    expect(auditEvent?.meta).toMatchObject({ inserted: 2, updated: 0, skipped: 1 });

    const [job] = await db.select().from(importJobTable).where(eq(importJobTable.id, jobId));
    expect(job).toBeUndefined();
  });

  it('skips a duplicate NIDN without updateExisting, and updates it with updateExisting', async () => {
    const userId = await createTestUserRow();
    getSessionUser.mockResolvedValue(actor(userId));

    await db.insert(dosenTable).values({ prodiId, nidn: '19810101003', nama: 'Nama Lama' });

    const jobWithoutUpdate = await saveImportJob({
      prodiId,
      createdBy: userId,
      entity: 'dosen',
      headers: ['NIDN', 'Nama'],
      rows: [row(2, '19810101003', 'duplicate')],
    });
    const withoutUpdate = await commitDosenImportAction({ jobId: jobWithoutUpdate.id, updateExisting: false });
    expect(withoutUpdate.ok).toBe(true);
    if (!withoutUpdate.ok) throw new Error('expected ok');
    expect(withoutUpdate.data).toEqual({ inserted: 0, updated: 0, skipped: 1 });

    const jobWithUpdate = await saveImportJob({
      prodiId,
      createdBy: userId,
      entity: 'dosen',
      headers: ['NIDN', 'Nama'],
      rows: [row(2, '19810101003', 'duplicate')],
    });
    const withUpdate = await commitDosenImportAction({ jobId: jobWithUpdate.id, updateExisting: true });
    expect(withUpdate.ok).toBe(true);
    if (!withUpdate.ok) throw new Error('expected ok');
    expect(withUpdate.data).toEqual({ inserted: 0, updated: 1, skipped: 0 });

    const [updated] = await db.select().from(dosenTable).where(eq(dosenTable.nidn, '19810101003'));
    expect(updated?.nama).toBe('Dosen 19810101003');
  });

  it('rejects a jobId that does not belong to the actor', async () => {
    const owner = await createTestUserRow();
    const stranger = await createTestUserRow();

    const { id: jobId } = await saveImportJob({ prodiId, createdBy: owner, entity: 'dosen', headers: ['NIDN'], rows: [row(2, '19810101004', 'valid')] });

    getSessionUser.mockResolvedValue(actor(stranger));
    const result = await commitDosenImportAction({ jobId, updateExisting: false });
    expect(result.ok).toBe(false);
    if (result.ok) throw new Error('expected failure');
    expect(result.code).toBe('NOT_FOUND');
  });

  it('rejects an expired job', async () => {
    const userId = await createTestUserRow();
    getSessionUser.mockResolvedValue(actor(userId));

    const { id: jobId } = await saveImportJob({ prodiId, createdBy: userId, entity: 'dosen', headers: ['NIDN'], rows: [row(2, '19810101005', 'valid')] });
    await db.update(importJobTable).set({ expiresAt: new Date(Date.now() - 1000) }).where(eq(importJobTable.id, jobId));

    const result = await commitDosenImportAction({ jobId, updateExisting: false });
    expect(result.ok).toBe(false);
    if (result.ok) throw new Error('expected failure');
    expect(result.code).toBe('NOT_FOUND');
  });
});
