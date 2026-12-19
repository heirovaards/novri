import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type { SessionUser } from '@shared/types/session-user.type';
import { getTestDb } from '../../../../../tests/helpers/get-test-db';
import { clearEntryTables } from '../../../../../tests/helpers/clear-entry-tables';
import { createTestUserRow } from '../../../../../tests/helpers/create-test-user-row';
import { seedOrganisation } from '../../../db/seed/seed-organisation';
import { seedAcademicYears } from '../../../db/seed/seed-academic-years';
import { academicYearTable } from '../../../db/tables/academic-year.table';
import { diseminasiTable } from '../../../db/tables/diseminasi.table';
import { dosenTable } from '../../../db/tables/dosen.table';
import { lkpsPeriodTable } from '../../../db/tables/lkps-period.table';
import { prodiTable } from '../../../db/tables/prodi.table';
import { tridharmaDosenTable } from '../../../db/tables/tridharma-dosen.table';
import { tridharmaTable } from '../../../db/tables/tridharma.table';

const { getSessionUser } = vi.hoisted(() => ({ getSessionUser: vi.fn() }));
vi.mock('../../../auth/get-session-user', () => ({ getSessionUser }));

const { listDiseminasiPkmQuery } = await import('./list-diseminasi-pkm.query');

const db = getTestDb();
let prodiId: string;
let ts2Id: string;
let ts1Id: string;
let tsId: string;
let outsideRangeYearId: string;
let dosenAId: string;
let dosenBId: string;

function actor(id: string, roles: SessionUser['roles'], dosenId: string | null = null): SessionUser {
  return { id, name: `User ${id}`, email: `${id}@test.local`, roles, prodiId, dosenId, mustChangePassword: false };
}

/** Each Diseminasi row needs its own linked PkM + Ketua, since `ownerDosenId` is read from that join. */
async function insertPkm(dosenId: string, judul: string): Promise<string> {
  const [pkm] = await db.insert(tridharmaTable).values({ prodiId, kind: 'pkm', judul, ownerDosenId: dosenId, status: 'verified' }).returning({ id: tridharmaTable.id });
  await db.insert(tridharmaDosenTable).values({ tridharmaId: pkm!.id, dosenId, peran: 'ketua' });
  return pkm!.id;
}

async function insertRow(values: Partial<typeof diseminasiTable.$inferInsert> & { tridharmaId: string; ownerDosenId: string }): Promise<string> {
  const merged = { prodiId, academicYearId: ts1Id, status: 'draft' as const, ...values };
  const [row] = await db.insert(diseminasiTable).values(merged).returning({ id: diseminasiTable.id });
  return row!.id;
}

async function clearPeriodScopedRows(): Promise<void> {
  await db.delete(diseminasiTable);
  await db.delete(tridharmaDosenTable);
  await db.delete(tridharmaTable);
  await clearEntryTables();
}

beforeAll(async () => {
  await seedOrganisation(db);
  await seedAcademicYears(db);
  const [prodi] = await db.select({ id: prodiTable.id }).from(prodiTable).limit(1);
  prodiId = prodi!.id;

  const years = await db.select({ id: academicYearTable.id, startYear: academicYearTable.startYear }).from(academicYearTable);
  const byStartYear = new Map(years.map((year) => [year.startYear, year.id]));
  ts2Id = byStartYear.get(2022)!;
  ts1Id = byStartYear.get(2023)!;
  tsId = byStartYear.get(2024)!;
  outsideRangeYearId = byStartYear.get(2018)!;

  await createTestUserRow({ id: 'kaprodi-dis-lq', email: 'kaprodi-dis-lq@test.local', name: 'Kaprodi Diseminasi LQ' });
  await createTestUserRow({ id: 'dtpr-a-dis-lq', email: 'dtpr-a-dis-lq@test.local', name: 'DTPR A Diseminasi LQ' });
  await createTestUserRow({ id: 'adminsistem-dis-lq', email: 'adminsistem-dis-lq@test.local', name: 'Admin Sistem Diseminasi LQ' });
});

beforeEach(async () => {
  await clearPeriodScopedRows();
  await db.delete(dosenTable);
  const [a] = await db.insert(dosenTable).values({ prodiId, nidn: '0404019090', nama: 'Dr. Awal Diseminasi' }).returning({ id: dosenTable.id });
  const [b] = await db.insert(dosenTable).values({ prodiId, nidn: '0404019091', nama: 'Dr. Besar Diseminasi' }).returning({ id: dosenTable.id });
  dosenAId = a!.id;
  dosenBId = b!.id;

  await db.insert(lkpsPeriodTable).values({ prodiId, tsYearId: tsId, status: 'open', createdBy: 'kaprodi-dis-lq' });

  getSessionUser.mockResolvedValue(actor('kaprodi-dis-lq', ['kaprodi']));
});

afterAll(async () => {
  await clearPeriodScopedRows();
  await db.delete(dosenTable);
});

describe('listDiseminasiPkmQuery', () => {
  it('returns an empty list with no period and with no rows', async () => {
    expect(await listDiseminasiPkmQuery()).toEqual([]);

    await clearEntryTables();
    expect(await listDiseminasiPkmQuery()).toEqual([]);
  });

  it("returns rows across TS-2..TS, ordered by Nama DTPR (the linked PkM's Ketua) then Judul then Tahun Akademik", async () => {
    const pkmB = await insertPkm(dosenBId, 'PkM B');
    const pkmA1 = await insertPkm(dosenAId, 'PkM A Pertama');
    const pkmA2 = await insertPkm(dosenAId, 'PkM A Kedua');
    await insertRow({ tridharmaId: pkmB, ownerDosenId: dosenBId, academicYearId: ts2Id });
    await insertRow({ tridharmaId: pkmA1, ownerDosenId: dosenAId, academicYearId: tsId });
    await insertRow({ tridharmaId: pkmA2, ownerDosenId: dosenAId, academicYearId: ts2Id });

    const rows = await listDiseminasiPkmQuery();

    expect(rows.map((row) => [row.dosenNama, row.pkmJudul, row.year.label])).toEqual([
      ['Dr. Awal Diseminasi', 'PkM A Kedua', 'TS-2'],
      ['Dr. Awal Diseminasi', 'PkM A Pertama', 'TS'],
      ['Dr. Besar Diseminasi', 'PkM B', 'TS-2'],
    ]);
    expect(rows[0]).toMatchObject({ status: 'draft', rowVersion: 1, buktiCount: 0 });
  });

  it('leaves out deleted rows and rows outside the period’s year range', async () => {
    const pkm = await insertPkm(dosenAId, 'PkM A');
    await insertRow({ tridharmaId: pkm, ownerDosenId: dosenAId, deletedAt: new Date() });
    await insertRow({ tridharmaId: pkm, ownerDosenId: dosenAId, academicYearId: outsideRangeYearId });

    expect(await listDiseminasiPkmQuery()).toEqual([]);
  });

  it('shows every Dosen’s rows to a DTPR as well (D-21 removed per-owner filtering)', async () => {
    const pkmA = await insertPkm(dosenAId, 'PkM A');
    const pkmB = await insertPkm(dosenBId, 'PkM B');
    await insertRow({ tridharmaId: pkmA, ownerDosenId: dosenAId });
    await insertRow({ tridharmaId: pkmB, ownerDosenId: dosenBId });

    expect(await listDiseminasiPkmQuery()).toHaveLength(2);

    getSessionUser.mockResolvedValue(actor('dtpr-a-dis-lq', ['dtpr'], dosenAId));
    const dtprRows = await listDiseminasiPkmQuery();
    expect(dtprRows).toHaveLength(2);
  });

  it('allows every signed-in role and turns an unauthenticated reader away', async () => {
    getSessionUser.mockResolvedValue(actor('adminsistem-dis-lq', ['admin_sistem']));

    await expect(listDiseminasiPkmQuery()).resolves.toBeDefined();

    getSessionUser.mockResolvedValue(null);
    await expect(listDiseminasiPkmQuery()).rejects.toThrow();
  });
});
