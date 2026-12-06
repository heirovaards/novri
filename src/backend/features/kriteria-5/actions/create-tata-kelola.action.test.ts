import { eq } from 'drizzle-orm';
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

const { createTataKelolaAction } = await import('./create-tata-kelola.action');

const db = getTestDb();
let prodiId: string;
let tsYearId: string;
let periodId: string;
let jenisId: string;

function actor(id: string, roles: SessionUser['roles']): SessionUser {
  return { id, name: `User ${id}`, email: `${id}@test.local`, roles, prodiId, dosenId: null, mustChangePassword: false };
}

/** Every field PRD §8.32 marks required on "Ajukan". */
const completeRow = { namaSistem: 'SIAKAD', akses: 'internet' as const, unitPengelola: 'UPT TIK' };

async function clearPeriodScopedRows(): Promise<void> {
  await db.delete(evidenceLinkTable);
  await db.delete(fileTable);
  await db.delete(tataKelolaTable);
  await clearEntryTables();
}

async function uploadFile(name: string): Promise<string> {
  const [file] = await db
    .insert(fileTable)
    .values({ prodiId, storageKey: `test/${name}`, originalName: name, mime: 'application/pdf', sizeBytes: 100, sha256: name, uploadedBy: 'adminprodi-tk-cc' })
    .returning({ id: fileTable.id });
  return file!.id;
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
  await createTestUserRow({ id: 'kaprodi-tk-cc', email: 'kaprodi-tk-cc@test.local', name: 'Kaprodi TK CC' });
  await createTestUserRow({ id: 'adminprodi-tk-cc', email: 'adminprodi-tk-cc@test.local', name: 'Admin Prodi TK CC' });
  await createTestUserRow({ id: 'dosen-tk-cc', email: 'dosen-tk-cc@test.local', name: 'Dosen TK CC' });
});

beforeEach(async () => {
  await clearPeriodScopedRows();
  const [period] = await db.insert(lkpsPeriodTable).values({ prodiId, tsYearId, status: 'open', createdBy: 'kaprodi-tk-cc' }).returning({ id: lkpsPeriodTable.id });
  periodId = period!.id;

  getSessionUser.mockResolvedValue(actor('adminprodi-tk-cc', ['admin_prodi']));
});

afterAll(clearPeriodScopedRows);

describe('createTataKelolaAction', () => {
  it('creates a draft identified by a reference option alone', async () => {
    const result = await createTataKelolaAction({ intent: 'draft', jenisId });

    expect(result).toMatchObject({ ok: true, data: { status: 'draft', rowVersion: 1 } });
    const [row] = await db.select().from(tataKelolaTable);
    expect(row).toMatchObject({ periodId, prodiId, jenisId, jenisCustom: null, namaSistem: null });
  });

  it('creates a draft identified by "Lainnya" free text alone', async () => {
    await createTataKelolaAction({ intent: 'draft', jenisCustom: 'Sistem Arsip Digital' });

    const [row] = await db.select().from(tataKelolaTable);
    expect(row).toMatchObject({ jenisId: null, jenisCustom: 'Sistem Arsip Digital' });
  });

  it('submits once every required field, a Jenis and Link Bukti are present', async () => {
    const fileId = await uploadFile('bukti-tata-kelola.pdf');

    const result = await createTataKelolaAction({ intent: 'submit', jenisId, ...completeRow, buktiFileIds: [fileId] });

    expect(result).toMatchObject({ ok: true, data: { status: 'submitted' } });
  });

  it('refuses a submit missing Link Bukti', async () => {
    const result = await createTataKelolaAction({ intent: 'submit', jenisId, ...completeRow });

    expect(result).toMatchObject({ ok: false, code: 'VALIDATION_FAILED' });
  });

  it('submits a "Lainnya"-path row without V-01 firing on the ref half it never had (the fix under test)', async () => {
    const fileId = await uploadFile('bukti-tata-kelola-custom.pdf');

    const result = await createTataKelolaAction({ intent: 'submit', jenisCustom: 'Sistem Arsip Digital', ...completeRow, buktiFileIds: [fileId] });

    expect(result).toMatchObject({ ok: true, data: { status: 'submitted' } });
  });

  it('lets several rows share the same Jenis (no V-22 on this entity)', async () => {
    await createTataKelolaAction({ intent: 'draft', jenisId, namaSistem: 'SIAKAD' });
    await createTataKelolaAction({ intent: 'draft', jenisId, namaSistem: 'SIMAK' });

    expect(await db.select().from(tataKelolaTable)).toHaveLength(2);
  });

  it('refuses a row with neither a reference option nor a custom label', async () => {
    expect(await createTataKelolaAction({ intent: 'draft' })).toMatchObject({ ok: false, code: 'INVALID_INPUT' });
  });

  it('refuses a Dosen and an absent session', async () => {
    getSessionUser.mockResolvedValue(actor('dosen-tk-cc', ['dosen']));
    expect(await createTataKelolaAction({ intent: 'draft', jenisId })).toMatchObject({ ok: false, code: 'FORBIDDEN' });

    getSessionUser.mockResolvedValue(null);
    expect(await createTataKelolaAction({ intent: 'draft', jenisId })).toMatchObject({ ok: false, code: 'UNAUTHENTICATED' });
  });

  it('refuses a locked period and a missing one', async () => {
    await db.update(lkpsPeriodTable).set({ status: 'locked', lockedAt: new Date() }).where(eq(lkpsPeriodTable.id, periodId));
    expect(await createTataKelolaAction({ intent: 'draft', jenisId })).toMatchObject({ ok: false, code: 'PERIOD_LOCKED' });

    await clearEntryTables();
    expect(await createTataKelolaAction({ intent: 'draft', jenisId })).toMatchObject({ ok: false, code: 'NO_ACTIVE_PERIOD' });
  });
});
