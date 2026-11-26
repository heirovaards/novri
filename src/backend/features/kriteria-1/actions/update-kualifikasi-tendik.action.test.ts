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
import { lkpsPeriodTable } from '../../../db/tables/lkps-period.table';
import { prodiTable } from '../../../db/tables/prodi.table';
import { refOptionTable } from '../../../db/tables/ref-option.table';
import { tendikKualifikasiTable } from '../../../db/tables/tendik-kualifikasi.table';

const { getSessionUser } = vi.hoisted(() => ({ getSessionUser: vi.fn() }));
vi.mock('../../../auth/get-session-user', () => ({ getSessionUser }));

const { updateKualifikasiTendikAction } = await import('./update-kualifikasi-tendik.action');

const db = getTestDb();
let prodiId: string;
let tsYearId: string;
let pustakawanId: string;
let laboranId: string;

function actor(id: string, roles: SessionUser['roles'], dosenId: string | null = null): SessionUser {
  return { id, name: `User ${id}`, email: `${id}@test.local`, roles, prodiId, dosenId, mustChangePassword: false };
}

async function insertRow(values: Partial<typeof tendikKualifikasiTable.$inferInsert> = {}): Promise<string> {
  const [row] = await db
    .insert(tendikKualifikasiTable)
    .values({ prodiId, academicYearId: tsYearId, jenisId: pustakawanId, status: 'draft', ...values })
    .returning({ id: tendikKualifikasiTable.id });
  return row!.id;
}

async function clearPeriodScopedRows(): Promise<void> {
  await db.delete(tendikKualifikasiTable);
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
  const options = await db.select({ id: refOptionTable.id, label: refOptionTable.label }).from(refOptionTable).where(eq(refOptionTable.type, 'jenis_tendik'));
  pustakawanId = options.find((option) => option.label === 'Pustakawan')!.id;
  laboranId = options.find((option) => option.label === 'Laboran/Teknisi')!.id;
  await createTestUserRow({ id: 'kaprodi-tendik-u', email: 'kaprodi-tendik-u@test.local', name: 'Kaprodi Tendik U' });
  await createTestUserRow({ id: 'adminprodi-tendik-u', email: 'adminprodi-tendik-u@test.local', name: 'Admin Prodi Tendik U' });
});

beforeEach(async () => {
  await clearPeriodScopedRows();
  await db.insert(lkpsPeriodTable).values({ prodiId, tsYearId, status: 'open', createdBy: 'kaprodi-tendik-u' });

  getSessionUser.mockResolvedValue(actor('adminprodi-tendik-u', ['admin_prodi']));
});

afterAll(clearPeriodScopedRows);

describe('updateKualifikasiTendikAction', () => {
  it('rewrites the row and bumps its version', async () => {
    const id = await insertRow();

    const result = await updateKualifikasiTendikAction({ intent: 'draft', id, rowVersion: 1, jenisId: pustakawanId, nS3: 2, unitKerja: 'Perpustakaan Pusat' });

    expect(result).toMatchObject({ ok: true, data: { id, rowVersion: 2 } });
    const [row] = await db.select().from(tendikKualifikasiTable).where(eq(tendikKualifikasiTable.id, id));
    expect(row).toMatchObject({ nS3: 2, unitKerja: 'Perpustakaan Pusat', rowVersion: 2 });
  });

  it('clears a field the user emptied', async () => {
    const id = await insertRow({ unitKerja: 'Perpustakaan Pusat' });

    await updateKualifikasiTendikAction({ intent: 'draft', id, rowVersion: 1, jenisId: pustakawanId, unitKerja: '' });

    const [row] = await db.select().from(tendikKualifikasiTable).where(eq(tendikKualifikasiTable.id, id));
    expect(row?.unitKerja).toBeNull();
  });

  it('keeps the row pinned to the active period’s TS year even if another were sent', async () => {
    const id = await insertRow();

    await updateKualifikasiTendikAction({ intent: 'draft', id, rowVersion: 1, jenisId: pustakawanId, academicYearId: randomUUID() });

    const [row] = await db.select().from(tendikKualifikasiTable).where(eq(tendikKualifikasiTable.id, id));
    expect(row?.academicYearId).toBe(tsYearId);
  });

  it('refuses taking a jenis another row already holds for the same year (V-22)', async () => {
    await insertRow({ jenisId: laboranId });
    const other = await insertRow();

    const result = await updateKualifikasiTendikAction({ intent: 'draft', id: other, rowVersion: 1, jenisId: laboranId });

    expect(result).toMatchObject({ ok: false, code: 'VALIDATION_FAILED' });
    if (result.ok) return;
    expect(result.violations?.[0]).toMatchObject({ ruleId: 'V-22', field: 'jenisId' });
    const [row] = await db.select().from(tendikKualifikasiTable).where(eq(tendikKualifikasiTable.id, other));
    expect(row).toMatchObject({ jenisId: pustakawanId, rowVersion: 1 });
  });

  it('refuses an update without an id or without a version', async () => {
    const id = await insertRow();

    expect(await updateKualifikasiTendikAction({ intent: 'draft', jenisId: pustakawanId })).toMatchObject({ ok: false, code: 'INVALID_INPUT' });
    expect(await updateKualifikasiTendikAction({ intent: 'draft', id, jenisId: pustakawanId })).toMatchObject({ ok: false, code: 'INVALID_INPUT' });
  });

  it('refuses a stale version and an unknown id', async () => {
    const id = await insertRow();

    expect(await updateKualifikasiTendikAction({ intent: 'draft', id, rowVersion: 7, jenisId: pustakawanId })).toMatchObject({ ok: false, code: 'CONFLICT' });
    expect(await updateKualifikasiTendikAction({ intent: 'draft', id: randomUUID(), rowVersion: 1, jenisId: pustakawanId })).toMatchObject({ ok: false, code: 'NOT_FOUND' });
  });

  it('submits a verified row back to submitted when a verifier edits it', async () => {
    const id = await insertRow({ nS3: 0, nS2: 0, nS1: 0, nD4: 0, nD3: 0, nD2: 0, nD1: 0, nSma: 0, unitKerja: 'Perpustakaan Pusat', status: 'verified' });

    const result = await updateKualifikasiTendikAction({
      intent: 'submit',
      id,
      rowVersion: 1,
      jenisId: pustakawanId,
      nS3: 0,
      nS2: 1,
      nS1: 0,
      nD4: 0,
      nD3: 0,
      nD2: 0,
      nD1: 0,
      nSma: 0,
      unitKerja: 'Perpustakaan Pusat',
    });

    expect(result).toMatchObject({ ok: true, data: { status: 'submitted' } });
  });
});
