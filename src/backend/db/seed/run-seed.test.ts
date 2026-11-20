import { sql } from 'drizzle-orm';
import { afterAll, describe, expect, it } from 'vitest';
import { getTestDb } from '../../../../tests/helpers/get-test-db';
import { clearEntryTables } from '../../../../tests/helpers/clear-entry-tables';
import { runSeed } from './run-seed';
import { fakultasTable } from '../tables/fakultas.table';
import { prodiTable } from '../tables/prodi.table';
import { academicYearTable } from '../tables/academic-year.table';
import { refOptionTable } from '../tables/ref-option.table';
import { mkDosenTable } from '../tables/mk-dosen.table';
import { cpmkTable } from '../tables/cpmk.table';
import { cplTable } from '../tables/cpl.table';
import { profilLulusanTable } from '../tables/profil-lulusan.table';
import { dosenYearTable } from '../tables/dosen-year.table';
import { userDosenTable } from '../tables/user-dosen.table';
import { mahasiswaTable } from '../tables/mahasiswa.table';
import { mitraTable } from '../tables/mitra.table';
import { mataKuliahTable } from '../tables/mata-kuliah.table';
import { dosenTable } from '../tables/dosen.table';
import { timPenyusunTable } from '../tables/tim-penyusun.table';
import { uppsProgramTable } from '../tables/upps-program.table';
import { identitasPengusulTable } from '../tables/identitas-pengusul.table';
import { lkpsPeriodTable } from '../tables/lkps-period.table';

const db = getTestDb();

async function countRows() {
  const [fakultas] = await db.select({ count: sql<number>`count(*)` }).from(fakultasTable);
  const [prodi] = await db.select({ count: sql<number>`count(*)` }).from(prodiTable);
  const [years] = await db.select({ count: sql<number>`count(*)` }).from(academicYearTable);
  const [refs] = await db.select({ count: sql<number>`count(*)` }).from(refOptionTable);
  return { fakultas: fakultas!.count, prodi: prodi!.count, years: years!.count, refs: refs!.count };
}

describe('runSeed', () => {
  // seedDemoData leaves real master-data rows (with FK references, e.g. Mitra -> jenis_mitra) in the
  // shared test database; other integration tests assume a clean slate for their own tables.
  afterAll(async () => {
    await db.delete(mkDosenTable);
    await db.delete(cpmkTable);
    await db.delete(cplTable);
    await db.delete(profilLulusanTable);
    await db.delete(dosenYearTable);
    await db.delete(userDosenTable);
    await db.delete(mahasiswaTable);
    await db.delete(mitraTable);
    await db.delete(mataKuliahTable);
    // Identitas before Dosen and the period: tim_penyusun references both.
    await db.delete(timPenyusunTable);
    await db.delete(uppsProgramTable);
    await db.delete(identitasPengusulTable);
    await db.delete(dosenTable);
    await clearEntryTables();
  });

  it('produces the same row counts when run twice', async () => {
    await runSeed(db);
    const first = await countRows();

    await runSeed(db);
    const second = await countRows();

    expect(second).toEqual(first);
  });
});
