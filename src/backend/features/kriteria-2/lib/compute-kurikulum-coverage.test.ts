import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { getTestDb } from '../../../../../tests/helpers/get-test-db';
import { seedOrganisation } from '../../../db/seed/seed-organisation';
import { cplTable } from '../../../db/tables/cpl.table';
import { cplPlTable } from '../../../db/tables/cpl-pl.table';
import { cpmkTable } from '../../../db/tables/cpmk.table';
import { cpmkMkTable } from '../../../db/tables/cpmk-mk.table';
import { mataKuliahTable } from '../../../db/tables/mata-kuliah.table';
import { mkPlTable } from '../../../db/tables/mk-pl.table';
import { prodiTable } from '../../../db/tables/prodi.table';
import { profilLulusanTable } from '../../../db/tables/profil-lulusan.table';
import { computeKurikulumCoverage } from './compute-kurikulum-coverage';

const db = getTestDb();
let prodiId: string;

beforeAll(async () => {
  await seedOrganisation(db);
  const [prodi] = await db.select({ id: prodiTable.id }).from(prodiTable).limit(1);
  prodiId = prodi!.id;
});

async function clearScoped(): Promise<void> {
  await db.delete(cpmkMkTable);
  await db.delete(cplPlTable);
  await db.delete(mkPlTable);
  await db.delete(cpmkTable);
  await db.delete(cplTable);
  await db.delete(mataKuliahTable);
  await db.delete(profilLulusanTable);
}

beforeEach(clearScoped);

// Without this, a test's fixtures would outlive the file and break whichever test file runs
// next — harmless today only because this file's last test creates no rows of its own.
afterAll(clearScoped);

describe('computeKurikulumCoverage', () => {
  it('counts active rows only, and tells mapped from unmapped on each of the three joins', async () => {
    const [mkMapped] = await db.insert(mataKuliahTable).values({ prodiId, kode: 'MK01', nama: 'Terpetakan', sks: 3, semester: 1 }).returning({ id: mataKuliahTable.id });
    const [mkUnmapped] = await db.insert(mataKuliahTable).values({ prodiId, kode: 'MK02', nama: 'Belum', sks: 3, semester: 1 }).returning({ id: mataKuliahTable.id });
    await db.insert(mataKuliahTable).values({ prodiId, kode: 'MK03', nama: 'Arsip', sks: 3, semester: 1, archivedAt: new Date() });

    const [pl] = await db.insert(profilLulusanTable).values({ prodiId, kode: 'PL1', deskripsi: 'PL Uji', sort: 1 }).returning({ id: profilLulusanTable.id });
    await db.insert(profilLulusanTable).values({ prodiId, kode: 'PL2', deskripsi: 'PL Arsip', sort: 2, archivedAt: new Date() });

    const [cplMapped] = await db.insert(cplTable).values({ prodiId, kode: 'CPL1', deskripsi: 'Terpetakan', sort: 1 }).returning({ id: cplTable.id });
    const [cplUnmapped] = await db.insert(cplTable).values({ prodiId, kode: 'CPL2', deskripsi: 'Belum', sort: 2 }).returning({ id: cplTable.id });

    const [cpmkMapped] = await db.insert(cpmkTable).values({ cplId: cplMapped!.id, kode: 'CPMK1.1', deskripsi: 'Terpetakan', sort: 1 }).returning({ id: cpmkTable.id });
    const [cpmkUnmapped] = await db.insert(cpmkTable).values({ cplId: cplMapped!.id, kode: 'CPMK1.2', deskripsi: 'Belum', sort: 2 }).returning({ id: cpmkTable.id });

    await db.insert(mkPlTable).values({ mataKuliahId: mkMapped!.id, profilLulusanId: pl!.id });
    await db.insert(cplPlTable).values({ cplId: cplMapped!.id, profilLulusanId: pl!.id });
    await db.insert(cpmkMkTable).values({ cpmkId: cpmkMapped!.id, mataKuliahId: mkMapped!.id });

    const coverage = await computeKurikulumCoverage(db, prodiId);

    expect(coverage.mk).toEqual({ total: 2, mapped: 1, unmapped: [{ id: mkUnmapped!.id, kode: 'MK02' }] });
    expect(coverage.pl).toEqual({ total: 1 });
    expect(coverage.cpl).toEqual({ total: 2, mapped: 1, unmapped: [{ id: cplUnmapped!.id, kode: 'CPL2' }] });
    expect(coverage.cpmk).toEqual({ total: 2, mapped: 1, unmapped: [{ id: cpmkUnmapped!.id, kode: 'CPMK1.2' }] });
  });

  it('reports every category empty when there is nothing to map', async () => {
    const coverage = await computeKurikulumCoverage(db, prodiId);
    expect(coverage).toEqual({ mk: { total: 0, mapped: 0, unmapped: [] }, pl: { total: 0 }, cpl: { total: 0, mapped: 0, unmapped: [] }, cpmk: { total: 0, mapped: 0, unmapped: [] } });
  });
});
