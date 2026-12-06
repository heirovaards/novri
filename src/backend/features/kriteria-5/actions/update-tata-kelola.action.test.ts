import { eq } from 'drizzle-orm';
import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type { SessionUser } from '@shared/types/session-user.type';
import { getTestDb } from '../../../../../tests/helpers/get-test-db';
import { clearEntryTables } from '../../../../../tests/helpers/clear-entry-tables';
import { createTestUserRow } from '../../../../../tests/helpers/create-test-user-row';
import { seedOrganisation } from '../../../db/seed/seed-organisation';
import { seedAcademicYears } from '../../../db/seed/seed-academic-years';
import { seedReferenceLists } from '../../../db/seed/seed-reference-lists';
import { academicYearTable } from '../../../db/tables/academic-year.table';
import { evidenceLinkTable } from '../../../db/tables/evidence-link.table';
import { fileTable } from '../../../db/tables/file.table';
import { lkpsPeriodTable } from '../../../db/tables/lkps-period.table';
import { prodiTable } from '../../../db/tables/prodi.table';
import { refOptionTable } from '../../../db/tables/ref-option.table';
import { tataKelolaTable } from '../../../db/tables/tata-kelola.table';

const { getSessionUser } = vi.hoisted(() => ({ getSessionUser: vi.fn() }));
vi.mock('../../../auth/get-session-user', () => ({ getSessionUser }));

const { updateTataKelolaAction } = await import('./update-tata-kelola.action');

const db = getTestDb();
let prodiId: string;
let tsYearId: string;
let periodId: string;
let jenisId: string;

function actor(id: string, roles: SessionUser['roles']): SessionUser {
  return { id, name: `User ${id}`, email: `${id}@test.local`, roles, prodiId, dosenId: null, mustChangePassword: false };
}

async function insertRow(values: Partial<typeof tataKelolaTable.$inferInsert> = {}): Promise<string> {
  const [row] = await db.insert(tataKelolaTable).values({ prodiId, periodId, jenisId, status: 'draft', ...values }).returning({ id: tataKelolaTable.id });
  return row!.id;
}

async function uploadFile(name: string): Promise<string> {
  const [file] = await db
    .insert(fileTable)
    .values({ prodiId, storageKey: `test/${name}`, originalName: name, mime: 'application/pdf', sizeBytes: 100, sha256: name, uploadedBy: 'adminprodi-tk-uc' })
    .returning({ id: fileTable.id });
  return file!.id;
}

async function clearPeriodScopedRows(): Promise<void> {
  await db.delete(evidenceLinkTable);
  await db.delete(fileTable);
  await db.delete(tataKelolaTable);
  await clearEntryTables();
}

beforeAll(async () => {
  await seedOrganisation(db);
  await seedAcademicYears(db);
  await seedReferenceLists(db);
  const [prodi] = await db.select({ id: prodiTable.id }).from(prodiTable).limit(1);
  prodiId = prodi!.id;
  const years = await db.select({ id: academicYearTable.id }).from(academicYearTable).orderBy(academicYearTable.label).limit(5);
  tsYearId = years[4]!.id;
  const [jenis] = await db.select({ id: refOptionTable.id }).from(refOptionTable).where(eq(refOptionTable.type, 'jenis_tata_kelola')).orderBy(refOptionTable.sort).limit(1);
  jenisId = jenis!.id;
  await createTestUserRow({ id: 'kaprodi-tk-uc', email: 'kaprodi-tk-uc@test.local', name: 'Kaprodi TK UC' });
  await createTestUserRow({ id: 'adminprodi-tk-uc', email: 'adminprodi-tk-uc@test.local', name: 'Admin Prodi TK UC' });
});

beforeEach(async () => {
  await clearPeriodScopedRows();
  const [period] = await db.insert(lkpsPeriodTable).values({ prodiId, tsYearId, status: 'open', createdBy: 'kaprodi-tk-uc' }).returning({ id: lkpsPeriodTable.id });
  periodId = period!.id;

  getSessionUser.mockResolvedValue(actor('adminprodi-tk-uc', ['admin_prodi']));
});

afterAll(clearPeriodScopedRows);

describe('updateTataKelolaAction', () => {
  it('rewrites the row and bumps its version', async () => {
    const id = await insertRow();

    const result = await updateTataKelolaAction({ intent: 'draft', id, rowVersion: 1, jenisId, namaSistem: 'SIAKAD', akses: 'internet', unitPengelola: 'UPT TIK' });

    expect(result).toMatchObject({ ok: true, data: { id, rowVersion: 2 } });
    const [row] = await db.select().from(tataKelolaTable).where(eq(tataKelolaTable.id, id));
    expect(row).toMatchObject({ namaSistem: 'SIAKAD', akses: 'internet', unitPengelola: 'UPT TIK', rowVersion: 2 });
  });

  it('switches from a reference option to "Lainnya" free text', async () => {
    const id = await insertRow();

    await updateTataKelolaAction({ intent: 'draft', id, rowVersion: 1, jenisId: '', jenisCustom: 'Sistem Arsip Digital' });

    const [row] = await db.select().from(tataKelolaTable).where(eq(tataKelolaTable.id, id));
    expect(row).toMatchObject({ jenisId: null, jenisCustom: 'Sistem Arsip Digital' });
  });

  it('submits an existing row once every required field and Link Bukti are present', async () => {
    const id = await insertRow();
    const fileId = await uploadFile('bukti-tata-kelola-update.pdf');

    const result = await updateTataKelolaAction({
      intent: 'submit',
      id,
      rowVersion: 1,
      jenisId,
      namaSistem: 'SIAKAD',
      akses: 'internet',
      unitPengelola: 'UPT TIK',
      buktiFileIds: [fileId],
    });

    expect(result).toMatchObject({ ok: true, data: { status: 'submitted' } });
  });

  it('refuses an update without an id or without a version', async () => {
    const id = await insertRow();

    expect(await updateTataKelolaAction({ intent: 'draft', jenisId })).toMatchObject({ ok: false, code: 'INVALID_INPUT' });
    expect(await updateTataKelolaAction({ intent: 'draft', id, jenisId })).toMatchObject({ ok: false, code: 'INVALID_INPUT' });
  });

  it('refuses a stale version, an unknown id and a deleted row', async () => {
    const id = await insertRow();

    expect(await updateTataKelolaAction({ intent: 'draft', id, rowVersion: 7, jenisId })).toMatchObject({ ok: false, code: 'CONFLICT' });
    expect(await updateTataKelolaAction({ intent: 'draft', id: randomUUID(), rowVersion: 1, jenisId })).toMatchObject({ ok: false, code: 'NOT_FOUND' });

    await db.update(tataKelolaTable).set({ deletedAt: new Date() }).where(eq(tataKelolaTable.id, id));
    expect(await updateTataKelolaAction({ intent: 'draft', id, rowVersion: 1, jenisId })).toMatchObject({ ok: false, code: 'NOT_FOUND' });
  });

  it('refuses an absent session', async () => {
    const id = await insertRow();
    getSessionUser.mockResolvedValue(null);

    expect(await updateTataKelolaAction({ intent: 'draft', id, rowVersion: 1, jenisId })).toMatchObject({ ok: false, code: 'UNAUTHENTICATED' });
  });

  it('refuses a locked period', async () => {
    const id = await insertRow();
    await db.update(lkpsPeriodTable).set({ status: 'locked', lockedAt: new Date() }).where(eq(lkpsPeriodTable.id, periodId));

    expect(await updateTataKelolaAction({ intent: 'draft', id, rowVersion: 1, jenisId })).toMatchObject({ ok: false, code: 'PERIOD_LOCKED' });
  });
});
