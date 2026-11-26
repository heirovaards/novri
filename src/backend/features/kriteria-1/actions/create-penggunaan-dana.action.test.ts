import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type { SessionUser } from '@shared/types/session-user.type';
import { getTestDb } from '../../../../../tests/helpers/get-test-db';
import { clearEntryTables } from '../../../../../tests/helpers/clear-entry-tables';
import { createTestUserRow } from '../../../../../tests/helpers/create-test-user-row';
import { seedAcademicYears } from '../../../db/seed/seed-academic-years';
import { seedOrganisation } from '../../../db/seed/seed-organisation';
import { seedReferenceLists } from '../../../db/seed/seed-reference-lists';
import { academicYearTable } from '../../../db/tables/academic-year.table';
import { danaTable } from '../../../db/tables/dana.table';
import { danaTahunTable } from '../../../db/tables/dana-tahun.table';
import { evidenceLinkTable } from '../../../db/tables/evidence-link.table';
import { fileTable } from '../../../db/tables/file.table';
import { lkpsPeriodTable } from '../../../db/tables/lkps-period.table';
import { prodiTable } from '../../../db/tables/prodi.table';
import { refOptionTable } from '../../../db/tables/ref-option.table';

const { getSessionUser } = vi.hoisted(() => ({ getSessionUser: vi.fn() }));
vi.mock('../../../auth/get-session-user', () => ({ getSessionUser }));

const { createPenggunaanDanaAction } = await import('./create-penggunaan-dana.action');

const db = getTestDb();
let prodiId: string;
let tsYearId: string;
let ts1YearId: string;
let ts2YearId: string;
let periodId: string;
let belanjaId: string;

function actor(id: string, roles: SessionUser['roles']): SessionUser {
  return { id, name: `User ${id}`, email: `${id}@test.local`, roles, prodiId, dosenId: null, mustChangePassword: false };
}

async function uploadFile(name: string): Promise<string> {
  const [file] = await db
    .insert(fileTable)
    .values({ prodiId, storageKey: `test/${name}`, originalName: name, mime: 'application/pdf', sizeBytes: 100, sha256: name, uploadedBy: 'kaprodi-dana-cpd' })
    .returning({ id: fileTable.id });
  return file!.id;
}

async function clearPeriodScopedRows(): Promise<void> {
  await db.delete(evidenceLinkTable);
  await db.delete(fileTable);
  await db.delete(danaTahunTable);
  await db.delete(danaTable);
  await clearEntryTables();
}

beforeAll(async () => {
  await seedOrganisation(db);
  await seedAcademicYears(db);
  await seedReferenceLists(db);
  const [prodi] = await db.select({ id: prodiTable.id }).from(prodiTable).limit(1);
  prodiId = prodi!.id;

  const [ts] = await db.select({ id: academicYearTable.id }).from(academicYearTable).where(eq(academicYearTable.startYear, 2025)).limit(1);
  const [ts1] = await db.select({ id: academicYearTable.id }).from(academicYearTable).where(eq(academicYearTable.startYear, 2024)).limit(1);
  const [ts2] = await db.select({ id: academicYearTable.id }).from(academicYearTable).where(eq(academicYearTable.startYear, 2023)).limit(1);
  tsYearId = ts!.id;
  ts1YearId = ts1!.id;
  ts2YearId = ts2!.id;

  const [belanja] = await db.select({ id: refOptionTable.id }).from(refOptionTable).where(eq(refOptionTable.type, 'penggunaan_dana')).limit(1);
  belanjaId = belanja!.id;

  await createTestUserRow({ id: 'kaprodi-dana-cpd', email: 'kaprodi-dana-cpd@test.local', name: 'Kaprodi Dana CPD' });
  await createTestUserRow({ id: 'dtpr-dana-cpd', email: 'dtpr-dana-cpd@test.local', name: 'DTPR Dana CPD' });
});

beforeEach(async () => {
  await clearPeriodScopedRows();
  const [period] = await db.insert(lkpsPeriodTable).values({ prodiId, tsYearId, status: 'open', createdBy: 'kaprodi-dana-cpd' }).returning({ id: lkpsPeriodTable.id });
  periodId = period!.id;

  getSessionUser.mockResolvedValue(actor('kaprodi-dana-cpd', ['kaprodi']));
});

afterAll(clearPeriodScopedRows);

describe('createPenggunaanDanaAction', () => {
  it('creates a draft row with kind fixed to "penggunaan"', async () => {
    const result = await createPenggunaanDanaAction({ intent: 'draft', kategoriId: belanjaId });

    expect(result).toMatchObject({ ok: true, data: { status: 'draft' } });
    const [row] = await db.select().from(danaTable);
    expect(row).toMatchObject({ kind: 'penggunaan', kategoriId: belanjaId });
  });

  it('submits once the three years and Link Bukti are present', async () => {
    const fileId = await uploadFile('bukti-belanja.pdf');

    const result = await createPenggunaanDanaAction({
      intent: 'submit',
      kategoriId: belanjaId,
      years: { [ts2YearId]: 1_000_000, [ts1YearId]: 2_000_000, [tsYearId]: 3_000_000 },
      buktiFileIds: [fileId],
    });

    // The actor is Kaprodi, so the submission is verified immediately (D-12).
    expect(result).toMatchObject({ ok: true, data: { status: 'verified' } });
  });

  it('does not collide with a Tabel 1.A.2 row that shares the same reference option', async () => {
    const [sumber] = await db.insert(danaTable).values({ prodiId, kind: 'sumber', kategoriId: belanjaId, status: 'draft' }).returning({ id: danaTable.id });

    const result = await createPenggunaanDanaAction({ intent: 'draft', kategoriId: belanjaId });

    expect(result.ok).toBe(true);
    expect(await db.select().from(danaTable)).toHaveLength(2);
    expect(sumber).toBeDefined();
  });

  it('refuses a second row for the same reference option within Tabel 1.A.3 (V-22)', async () => {
    await createPenggunaanDanaAction({ intent: 'draft', kategoriId: belanjaId });

    const second = await createPenggunaanDanaAction({ intent: 'draft', kategoriId: belanjaId });

    expect(second).toMatchObject({ ok: false, code: 'VALIDATION_FAILED' });
    if (second.ok) return;
    expect(second.violations).toContainEqual({ ruleId: 'V-22', severity: 'error', field: 'kategoriId', message: 'Penggunaan dana ini sudah ada di tabel ini.' });
  });

  it('refuses a DTPR', async () => {
    getSessionUser.mockResolvedValue(actor('dtpr-dana-cpd', ['dtpr']));
    expect(await createPenggunaanDanaAction({ intent: 'draft', kategoriId: belanjaId })).toMatchObject({ ok: false, code: 'FORBIDDEN' });
  });

  it('refuses a locked period', async () => {
    await db.update(lkpsPeriodTable).set({ status: 'locked', lockedAt: new Date() }).where(eq(lkpsPeriodTable.id, periodId));

    expect(await createPenggunaanDanaAction({ intent: 'draft', kategoriId: belanjaId })).toMatchObject({ ok: false, code: 'PERIOD_LOCKED' });
  });
});
