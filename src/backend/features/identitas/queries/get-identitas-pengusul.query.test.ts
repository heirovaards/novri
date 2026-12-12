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
import { identitasPengusulTable } from '../../../db/tables/identitas-pengusul.table';
import { lkpsPeriodTable } from '../../../db/tables/lkps-period.table';
import { prodiTable } from '../../../db/tables/prodi.table';
import { refOptionTable } from '../../../db/tables/ref-option.table';

const { getSessionUser } = vi.hoisted(() => ({ getSessionUser: vi.fn() }));
vi.mock('../../../auth/get-session-user', () => ({ getSessionUser }));

const { getIdentitasPengusulQuery } = await import('./get-identitas-pengusul.query');

const db = getTestDb();
let prodiId: string;
let tsYearId: string;
let olderYearId: string;
let periodId: string;
let peringkatId: string;
let peringkatLabel: string;

function actor(id: string, roles: SessionUser['roles']): SessionUser {
  return { id, name: `User ${id}`, email: `${id}@test.local`, roles, prodiId, dosenId: null, mustChangePassword: false };
}

async function clearPeriodScopedRows(): Promise<void> {
  await db.delete(identitasPengusulTable);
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
  olderYearId = years[3]!.id;
  const [peringkat] = await db.select().from(refOptionTable).where(eq(refOptionTable.type, 'peringkat_akreditasi')).limit(1);
  peringkatId = peringkat!.id;
  peringkatLabel = peringkat!.label;
  await createTestUserRow({ id: 'kaprodi-idp-gip', email: 'kaprodi-idp-gip@test.local', name: 'Kaprodi IDP GIP' });
  await createTestUserRow({ id: 'dosen-idp-gip', email: 'dosen-idp-gip@test.local', name: 'Dosen IDP GIP' });
});

beforeEach(async () => {
  await clearPeriodScopedRows();
  const [period] = await db
    .insert(lkpsPeriodTable)
    .values({ prodiId, tsYearId, status: 'open', createdBy: 'kaprodi-idp-gip' })
    .returning({ id: lkpsPeriodTable.id });
  periodId = period!.id;

  getSessionUser.mockResolvedValue(actor('kaprodi-idp-gip', ['kaprodi']));
});

afterAll(clearPeriodScopedRows);

describe('getIdentitasPengusulQuery', () => {
  it('returns null when the period has no row yet', async () => {
    expect(await getIdentitasPengusulQuery()).toBeNull();
  });

  it('returns null when the prodi has no period at all', async () => {
    await clearEntryTables();

    expect(await getIdentitasPengusulQuery()).toBeNull();
  });

  it('returns the active period’s row with its reference label resolved', async () => {
    await db.insert(identitasPengusulTable).values({
      prodiId,
      periodId,
      perguruanTinggi: 'Universitas Katolik Indonesia Atma Jaya',
      namaPs: 'Sistem Informasi',
      skPtTanggal: '1960-06-01',
      tahunPertama: 2019,
      peringkatId,
      status: 'submitted',
    });

    const detail = await getIdentitasPengusulQuery();

    expect(detail).toMatchObject({
      perguruanTinggi: 'Universitas Katolik Indonesia Atma Jaya',
      namaPs: 'Sistem Informasi',
      skPtTanggal: '1960-06-01',
      tahunPertama: 2019,
      peringkatId,
      peringkatLabel,
      status: 'submitted',
      rowVersion: 1,
      returnNote: null,
    });
  });

  it('carries the return note so the form can show it to the owner (FR-09.4)', async () => {
    await db.insert(identitasPengusulTable).values({ prodiId, periodId, perguruanTinggi: 'UAJ', status: 'returned', returnNote: 'Nomor SK belum sesuai.' });

    expect(await getIdentitasPengusulQuery()).toMatchObject({ status: 'returned', returnNote: 'Nomor SK belum sesuai.' });
  });

  it('ignores a deleted row and a row of another period', async () => {
    await db.insert(identitasPengusulTable).values({ prodiId, periodId, perguruanTinggi: 'UAJ', deletedAt: new Date() });
    expect(await getIdentitasPengusulQuery()).toBeNull();

    const [older] = await db
      .insert(lkpsPeriodTable)
      .values({ prodiId, tsYearId: olderYearId, status: 'locked', lockedAt: new Date(), createdBy: 'kaprodi-idp-gip' })
      .returning({ id: lkpsPeriodTable.id });
    await db.insert(identitasPengusulTable).values({ prodiId, periodId: older!.id, perguruanTinggi: 'Periode lain' });

    expect(await getIdentitasPengusulQuery()).toBeNull();
  });

  it('allows every signed-in role and turns an unauthenticated reader away', async () => {
    getSessionUser.mockResolvedValue(actor('dosen-idp-gip', ['dosen']));

    await expect(getIdentitasPengusulQuery()).resolves.toBeDefined();

    getSessionUser.mockResolvedValue(null);
    await expect(getIdentitasPengusulQuery()).rejects.toThrow();
  });
});
