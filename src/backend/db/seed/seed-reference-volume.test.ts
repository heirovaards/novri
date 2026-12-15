import { mkdtempSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { isNotNull, like, sql } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { getTestDb } from '../../../../tests/helpers/get-test-db';
import { clearEntryTables } from '../../../../tests/helpers/clear-entry-tables';
import { runSeed } from './run-seed';
import { cpmkMkTable } from '../tables/cpmk-mk.table';
import { cplPlTable } from '../tables/cpl-pl.table';
import { mkPlTable } from '../tables/mk-pl.table';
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
import { tridharmaTable } from '../tables/tridharma.table';
import { publikasiTable } from '../tables/publikasi.table';
import { hkiTable } from '../tables/hki.table';
import { evidenceLinkTable } from '../tables/evidence-link.table';
import { fileTable } from '../tables/file.table';

const db = getTestDb();

function listStoredFiles(dir: string): string[] {
  const entries = readdirSync(dir, { withFileTypes: true });
  const files: string[] = [];
  for (const entry of entries) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      files.push(...listStoredFiles(full));
    } else if (entry.isFile()) {
      files.push(full);
    }
  }
  return files;
}

async function getReferenceCounts() {
  const [dosen] = await db.select({ count: sql<number>`count(*)::int` }).from(dosenTable);
  const [mahasiswa] = await db.select({ count: sql<number>`count(*)::int` }).from(mahasiswaTable);
  const [tridharma] = await db.select({ count: sql<number>`count(*)::int` }).from(tridharmaTable);
  const [tridharmaWithHibah] = await db
    .select({ count: sql<number>`count(*)::int` })
    .from(tridharmaTable)
    .where(isNotNull(tridharmaTable.jenisHibahId));
  const [publikasi] = await db.select({ count: sql<number>`count(*)::int` }).from(publikasiTable);
  const [hki] = await db.select({ count: sql<number>`count(*)::int` }).from(hkiTable);
  const [files] = await db.select({ count: sql<number>`count(*)::int` }).from(fileTable);
  const [distinctRefKeys] = await db
    .select({ count: sql<number>`count(distinct ${fileTable.storageKey})::int` })
    .from(fileTable)
    .where(like(fileTable.sha256, 'ref-vol-sha256-%'));

  return {
    dosen: dosen!.count,
    mahasiswa: mahasiswa!.count,
    tridharma: tridharma!.count,
    tridharmaWithHibah: tridharmaWithHibah!.count,
    publikasi: publikasi!.count,
    hki: hki!.count,
    publikasiAndHki: publikasi!.count + hki!.count,
    files: files!.count,
    distinctRefStorageKeys: distinctRefKeys!.count,
  };
}

describe('runSeed with volume=reference', () => {
  let prevStoragePath: string | undefined;
  let tempStorageDir: string;

  beforeAll(() => {
    prevStoragePath = process.env.STORAGE_LOCAL_PATH;
    tempStorageDir = mkdtempSync(path.join(tmpdir(), 'lkps-ref-vol-'));
    process.env.STORAGE_LOCAL_PATH = tempStorageDir;
  });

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

  it('seeds at least reference volume (50 Dosen, 1,000 Mahasiswa, 500 Penelitian/PkM, 500 Publikasi/HKI, 1,000 files on one stored blob) and is idempotent', async () => {
    await runSeed(db, { volume: 'reference' });
    const first = await getReferenceCounts();

    expect(first.dosen).toBeGreaterThanOrEqual(50);
    expect(first.mahasiswa).toBeGreaterThanOrEqual(1_000);
    expect(first.tridharma).toBeGreaterThanOrEqual(500);
    expect(first.tridharmaWithHibah).toBeGreaterThanOrEqual(500);
    expect(first.publikasiAndHki).toBeGreaterThanOrEqual(500);
    expect(first.files).toBeGreaterThanOrEqual(1_000);
    expect(first.distinctRefStorageKeys).toBe(1);
    // 3 small demo blobs from `seedDemoData` plus 1 shared blob for all 1,000 reference-volume rows.
    expect(listStoredFiles(tempStorageDir)).toHaveLength(4);

    await runSeed(db, { volume: 'reference' });
    const second = await getReferenceCounts();
    expect(second).toEqual(first);
  }, 60_000);
});
