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
import { mkPlTable } from '../tables/mk-pl.table';
import { cplPlTable } from '../tables/cpl-pl.table';
import { cpmkMkTable } from '../tables/cpmk-mk.table';
import { cpmkTable } from '../tables/cpmk.table';
import { cplTable } from '../tables/cpl.table';
import { profilLulusanTable } from '../tables/profil-lulusan.table';
import { dosenYearTable } from '../tables/dosen-year.table';
import { userDosenTable } from '../tables/user-dosen.table';
import { mahasiswaTable } from '../tables/mahasiswa.table';
import { mitraTable } from '../tables/mitra.table';
import { mataKuliahTable } from '../tables/mata-kuliah.table';
import { dosenTable } from '../tables/dosen.table';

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
    // Every entity row (identitas_pengusul, upps_program, tim_penyusun, and phase 08's
    // pimpinan_unit/dana/ewmp/spmi_unit) first: several reference Dosen (tim_penyusun, ewmp) or
    // the period (most of them), so this has to run before `dosenTable` is cleared below, not
    // after — `clearEntryTables` already handles every entity, its children and the period itself
    // in FK-safe order, so the explicit identitas-table deletes that used to run first are no
    // longer needed.
    await clearEntryTables();
    // Phase 10's curriculum joins (`mk_pl`/`cpl_pl`/`cpmk_mk`) are master-data links, not
    // `kurikulum_pemetaan` children (TRD/entity-registry.ts's own note), so `clearEntryTables`
    // never touches them — they must go before the master rows they reference below, or deleting
    // `cpmkTable`/`cplTable`/`mataKuliahTable`/`profilLulusanTable` throws and the rest of this
    // `afterAll` (down to `dosenTable`) never runs, leaking rows into every later test file.
    await db.delete(cpmkMkTable);
    await db.delete(cplPlTable);
    await db.delete(mkPlTable);
    await db.delete(mkDosenTable);
    await db.delete(cpmkTable);
    await db.delete(cplTable);
    await db.delete(profilLulusanTable);
    await db.delete(dosenYearTable);
    await db.delete(userDosenTable);
    await db.delete(mahasiswaTable);
    await db.delete(mitraTable);
    await db.delete(mataKuliahTable);
    await db.delete(dosenTable);
  });

  it('produces the same row counts when run twice', async () => {
    await runSeed(db);
    const first = await countRows();

    await runSeed(db);
    const second = await countRows();

    expect(second).toEqual(first);
  });
});
