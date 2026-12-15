import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { and, eq, sql } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { getTestDb } from '../../../../tests/helpers/get-test-db';
import { clearEntryTables } from '../../../../tests/helpers/clear-entry-tables';
import { runSeed } from './run-seed';
import { fakultasTable } from '../tables/fakultas.table';
import { prodiTable } from '../tables/prodi.table';
import { academicYearTable } from '../tables/academic-year.table';
import { refOptionTable } from '../tables/ref-option.table';
import { danaTable } from '../tables/dana.table';
import { tendikKualifikasiTable } from '../tables/tendik-kualifikasi.table';
import { mhsKondisiTable } from '../tables/mhs-kondisi.table';
import { kepuasanSurveyTable } from '../tables/kepuasan-survey.table';
import { kepuasanItemTable } from '../tables/kepuasan-item.table';
import { prasaranaTable } from '../tables/prasarana.table';
import { evidenceLinkTable } from '../tables/evidence-link.table';
import { periodAttachmentTable } from '../tables/period-attachment.table';
import { fileTable } from '../tables/file.table';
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
  const [fakultas] = await db.select({ count: sql<number>`count(*)::int` }).from(fakultasTable);
  const [prodi] = await db.select({ count: sql<number>`count(*)::int` }).from(prodiTable);
  const [years] = await db.select({ count: sql<number>`count(*)::int` }).from(academicYearTable);
  const [refs] = await db.select({ count: sql<number>`count(*)::int` }).from(refOptionTable);
  const [penggunaanDana] = await db.select({ count: sql<number>`count(*)::int` }).from(danaTable).where(eq(danaTable.kind, 'penggunaan'));
  const [tendik] = await db.select({ count: sql<number>`count(*)::int` }).from(tendikKualifikasiTable);
  const [mhsKondisi] = await db.select({ count: sql<number>`count(*)::int` }).from(mhsKondisiTable);
  const [kepuasanSurvey] = await db.select({ count: sql<number>`count(*)::int` }).from(kepuasanSurveyTable);
  const [kepuasanItem] = await db.select({ count: sql<number>`count(*)::int` }).from(kepuasanItemTable);
  const [prasaranaPkm] = await db.select({ count: sql<number>`count(*)::int` }).from(prasaranaTable).where(and(eq(prasaranaTable.usePkm, true)));
  const [files] = await db.select({ count: sql<number>`count(*)::int` }).from(fileTable);
  const [evidenceLinks] = await db.select({ count: sql<number>`count(*)::int` }).from(evidenceLinkTable);
  const [periodAttachments] = await db.select({ count: sql<number>`count(*)::int` }).from(periodAttachmentTable);
  return {
    fakultas: fakultas!.count,
    prodi: prodi!.count,
    years: years!.count,
    refs: refs!.count,
    penggunaanDana: penggunaanDana!.count,
    tendik: tendik!.count,
    mhsKondisi: mhsKondisi!.count,
    kepuasanSurvey: kepuasanSurvey!.count,
    kepuasanItem: kepuasanItem!.count,
    prasaranaPkm: prasaranaPkm!.count,
    files: files!.count,
    evidenceLinks: evidenceLinks!.count,
    periodAttachments: periodAttachments!.count,
  };
}

describe('runSeed', () => {
  let prevStoragePath: string | undefined;
  let tempStorageDir: string;

  beforeAll(() => {
    prevStoragePath = process.env.STORAGE_LOCAL_PATH;
    tempStorageDir = mkdtempSync(path.join(tmpdir(), 'lkps-run-seed-'));
    process.env.STORAGE_LOCAL_PATH = tempStorageDir;
  });

  // seedDemoData leaves real master-data rows (with FK references, e.g. Mitra -> jenis_mitra) in the
  // shared test database; other integration tests assume a clean slate for their own tables.
  afterAll(async () => {
    await db.delete(evidenceLinkTable);
    await clearEntryTables();
    await db.delete(fileTable);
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

    if (prevStoragePath === undefined) {
      delete process.env.STORAGE_LOCAL_PATH;
    } else {
      process.env.STORAGE_LOCAL_PATH = prevStoragePath;
    }
    rmSync(tempStorageDir, { recursive: true, force: true });
  });

  it('seeds all demo coverage tables and produces the same row counts when run twice', async () => {
    await runSeed(db);
    const first = await countRows();

    expect(first.penggunaanDana).toBeGreaterThanOrEqual(3);
    expect(first.tendik).toBeGreaterThanOrEqual(3);
    expect(first.mhsKondisi).toBe(3);
    expect(first.kepuasanSurvey).toBe(1);
    expect(first.kepuasanItem).toBe(7);
    expect(first.prasaranaPkm).toBeGreaterThanOrEqual(1);
    expect(first.files).toBe(3);
    expect(first.evidenceLinks).toBeGreaterThan(0);
    expect(first.periodAttachments).toBe(3);

    await runSeed(db);
    const second = await countRows();

    expect(second).toEqual(first);
  });
});
