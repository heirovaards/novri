import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type { SessionUser } from '@shared/types/session-user.type';
import { getTestDb } from '../../../../../tests/helpers/get-test-db';
import { clearEntryTables } from '../../../../../tests/helpers/clear-entry-tables';
import { createTestUserRow } from '../../../../../tests/helpers/create-test-user-row';
import { seedOrganisation } from '../../../db/seed/seed-organisation';
import { seedAcademicYears } from '../../../db/seed/seed-academic-years';
import { academicYearTable } from '../../../db/tables/academic-year.table';
import { identitasPengusulTable } from '../../../db/tables/identitas-pengusul.table';
import { lkpsPeriodTable } from '../../../db/tables/lkps-period.table';
import { pimpinanUnitTable } from '../../../db/tables/pimpinan-unit.table';
import { prodiTable } from '../../../db/tables/prodi.table';

const { getSessionUser } = vi.hoisted(() => ({ getSessionUser: vi.fn() }));
vi.mock('../../../auth/get-session-user', () => ({ getSessionUser }));

const { getCriterionCompletenessQuery } = await import('./get-criterion-completeness.query');

const db = getTestDb();
let prodiId: string;
let tsYearId: string;
let periodId: string;

function actor(id: string, roles: SessionUser['roles']): SessionUser {
  return { id, name: `User ${id}`, email: `${id}@test.local`, roles, prodiId, dosenId: null, mustChangePassword: false };
}

async function clearAll(): Promise<void> {
  await db.delete(pimpinanUnitTable);
  await db.delete(identitasPengusulTable);
  await clearEntryTables();
}

beforeAll(async () => {
  await seedOrganisation(db);
  await seedAcademicYears(db);
  const [prodi] = await db.select({ id: prodiTable.id }).from(prodiTable).limit(1);
  prodiId = prodi!.id;
  await createTestUserRow({ id: 'kaprodi-ccq', email: 'kaprodi-ccq@test.local', name: 'Kaprodi CCQ' });

  const [tsYear] = await db.select().from(academicYearTable).where(eq(academicYearTable.startYear, 2025)).limit(1);
  tsYearId = tsYear!.id;
});

beforeEach(async () => {
  await clearAll();
  const [period] = await db.insert(lkpsPeriodTable).values({ prodiId, tsYearId, status: 'open', createdBy: 'kaprodi-ccq' }).returning({ id: lkpsPeriodTable.id });
  periodId = period!.id;

  getSessionUser.mockResolvedValue(actor('kaprodi-ccq', ['kaprodi']));
});

afterAll(clearAll);

describe('getCriterionCompletenessQuery', () => {
  it('returns null with no active period', async () => {
    await clearEntryTables();
    expect(await getCriterionCompletenessQuery()).toBeNull();
  });

  it('returns Identitas plus all six criteria, each with its own complete/total count', async () => {
    const rows = await getCriterionCompletenessQuery();

    expect(rows).not.toBeNull();
    expect(rows!.map((row) => row.key)).toEqual(['identitas', 1, 2, 3, 4, 5, 6]);
    for (const row of rows!) expect(row).toMatchObject({ complete: 0, percent: 0 });
    expect(rows!.find((row) => row.key === 1)).toMatchObject({ label: '1. Budaya Mutu', href: '/kriteria-1/pratinjau' });
    expect(rows!.find((row) => row.key === 'identitas')).toMatchObject({ label: 'Identitas', total: 3, href: '/identitas/pengusul' });
  });

  it('moves a criterion forward once one of its tables is complete', async () => {
    await db.insert(pimpinanUnitTable).values({
      prodiId,
      periodId,
      status: 'verified',
      unitKerja: 'Program Studi Sistem Informasi',
      namaKetua: '[Nama Dosen 1]',
      periodeJabatan: '2024-2028',
      pendidikanTerakhir: 'S3',
      jabatanFungsional: 'Lektor',
      tupoksi: 'Memimpin penyelenggaraan program studi.',
    });

    const rows = await getCriterionCompletenessQuery();
    const kriteria1 = rows!.find((row) => row.key === 1)!;

    expect(kriteria1.complete).toBe(1);
    expect(kriteria1.percent).toBeGreaterThan(0);
  });

  it('gives a dosen the full breakdown and turns a caller with no roles away', async () => {
    getSessionUser.mockResolvedValue(actor('dosen-ccq', ['dosen']));
    await createTestUserRow({ id: 'dosen-ccq', email: 'dosen-ccq@test.local', name: 'Dosen CCQ' });
    expect(await getCriterionCompletenessQuery()).not.toBeNull();

    getSessionUser.mockResolvedValue(actor('dosen-ccq', []));
    await expect(getCriterionCompletenessQuery()).rejects.toThrow();
  });
});
