import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type { SessionUser } from '@shared/types/session-user.type';
import { getTestDb } from '../../../../../tests/helpers/get-test-db';
import { clearEntryTables } from '../../../../../tests/helpers/clear-entry-tables';
import { createTestUserRow } from '../../../../../tests/helpers/create-test-user-row';
import { seedOrganisation } from '../../../db/seed/seed-organisation';
import { seedAcademicYears } from '../../../db/seed/seed-academic-years';
import { academicYearTable } from '../../../db/tables/academic-year.table';
import { kurikulumPemetaanTable } from '../../../db/tables/kurikulum-pemetaan.table';
import { lkpsPeriodTable } from '../../../db/tables/lkps-period.table';
import { mataKuliahTable } from '../../../db/tables/mata-kuliah.table';
import { mkPlTable } from '../../../db/tables/mk-pl.table';
import { prodiTable } from '../../../db/tables/prodi.table';
import { profilLulusanTable } from '../../../db/tables/profil-lulusan.table';

const { getSessionUser } = vi.hoisted(() => ({ getSessionUser: vi.fn() }));
vi.mock('../../../auth/get-session-user', () => ({ getSessionUser }));

const { getKurikulumPemetaanQuery } = await import('./get-kurikulum-pemetaan.query');

const db = getTestDb();
let prodiId: string;
let tsYearId: string;
let periodId: string;

function actor(roles: SessionUser['roles']): SessionUser {
  return { id: 'kaprodi-gkp', name: 'User', email: 'gkp@test.local', roles, prodiId, dosenId: null, mustChangePassword: false };
}

async function clearScoped(): Promise<void> {
  await db.delete(mkPlTable);
  await db.delete(mataKuliahTable);
  await db.delete(profilLulusanTable);
  await clearEntryTables();
}

beforeAll(async () => {
  await seedOrganisation(db);
  await seedAcademicYears(db);
  const [prodi] = await db.select({ id: prodiTable.id }).from(prodiTable).limit(1);
  prodiId = prodi!.id;
  const years = await db.select({ id: academicYearTable.id }).from(academicYearTable).orderBy(academicYearTable.label).limit(5);
  tsYearId = years[4]!.id;
  await createTestUserRow({ id: 'kaprodi-gkp', email: 'gkp@test.local', name: 'Kaprodi GKP' });
});

beforeEach(async () => {
  await clearScoped();
  const [period] = await db.insert(lkpsPeriodTable).values({ prodiId, tsYearId, status: 'open', createdBy: 'kaprodi-gkp' }).returning({ id: lkpsPeriodTable.id });
  periodId = period!.id;
  getSessionUser.mockResolvedValue(actor(['admin_prodi']));
});

afterAll(clearScoped);

describe('getKurikulumPemetaanQuery', () => {
  it('returns null when there is no active period', async () => {
    await clearEntryTables();
    expect(await getKurikulumPemetaanQuery()).toBeNull();
  });

  it('answers a draft placeholder with real coverage counts when no row exists yet', async () => {
    await db.insert(mataKuliahTable).values({ prodiId, kode: 'MK01', nama: 'MK', sks: 3, semester: 1 });

    const result = await getKurikulumPemetaanQuery();

    expect(result).toMatchObject({ id: null, status: 'draft', rowVersion: 0, returnNote: null, warningNote: null, mk: { mapped: 0, total: 1 } });
  });

  it('carries the stored row and a null warning note when fully mapped', async () => {
    const [mk] = await db.insert(mataKuliahTable).values({ prodiId, kode: 'MK01', nama: 'MK', sks: 3, semester: 1 }).returning({ id: mataKuliahTable.id });
    const [pl] = await db.insert(profilLulusanTable).values({ prodiId, kode: 'PL1', deskripsi: 'PL', sort: 1 }).returning({ id: profilLulusanTable.id });
    await db.insert(mkPlTable).values({ mataKuliahId: mk!.id, profilLulusanId: pl!.id });
    const [kp] = await db.insert(kurikulumPemetaanTable).values({ periodId, prodiId, status: 'submitted' }).returning({ id: kurikulumPemetaanTable.id });

    const result = await getKurikulumPemetaanQuery();

    expect(result).toMatchObject({ id: kp!.id, status: 'submitted', mk: { mapped: 1, total: 1 }, pl: { total: 1 }, warningNote: null });
  });

  it('carries V-23\'s current message when a category is unmapped', async () => {
    await db.insert(mataKuliahTable).values({ prodiId, kode: 'MK01', nama: 'MK', sks: 3, semester: 1 });
    await db.insert(kurikulumPemetaanTable).values({ periodId, prodiId, status: 'submitted' });

    const result = await getKurikulumPemetaanQuery();

    expect(result?.warningNote).toBe('1 mata kuliah belum terpetakan sepenuhnya.');
  });

  it('is reachable by curriculum.edit_own alone (a Dosen on 2.B.1/2.B.3)', async () => {
    getSessionUser.mockResolvedValue({ ...actor(['dosen']), dosenId: 'dosen-gkp' });
    expect(await getKurikulumPemetaanQuery()).not.toBeNull();
  });
});
