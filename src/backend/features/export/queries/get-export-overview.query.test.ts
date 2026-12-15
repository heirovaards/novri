import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import type { SessionUser } from '@shared/types/session-user.type';
import { clearEntryTables } from '../../../../../tests/helpers/clear-entry-tables';
import { createTestUserRow } from '../../../../../tests/helpers/create-test-user-row';
import { getTestDb } from '../../../../../tests/helpers/get-test-db';
import { runSeed } from '../../../db/seed/run-seed';
import { cplPlTable } from '../../../db/tables/cpl-pl.table';
import { cplTable } from '../../../db/tables/cpl.table';
import { cpmkMkTable } from '../../../db/tables/cpmk-mk.table';
import { cpmkTable } from '../../../db/tables/cpmk.table';
import { dosenTable } from '../../../db/tables/dosen.table';
import { dosenYearTable } from '../../../db/tables/dosen-year.table';
import { evidenceLinkTable } from '../../../db/tables/evidence-link.table';
import { fileTable } from '../../../db/tables/file.table';
import { mahasiswaTable } from '../../../db/tables/mahasiswa.table';
import { mataKuliahTable } from '../../../db/tables/mata-kuliah.table';
import { mitraTable } from '../../../db/tables/mitra.table';
import { mkDosenTable } from '../../../db/tables/mk-dosen.table';
import { mkPlTable } from '../../../db/tables/mk-pl.table';
import { prodiTable } from '../../../db/tables/prodi.table';
import { profilLulusanTable } from '../../../db/tables/profil-lulusan.table';
import { userDosenTable } from '../../../db/tables/user-dosen.table';

const { getSessionUser } = vi.hoisted(() => ({ getSessionUser: vi.fn() }));
vi.mock('../../../auth/get-session-user', () => ({ getSessionUser }));

const { getExportOverviewQuery } = await import('./get-export-overview.query');

const db = getTestDb();
let prodiId: string;
let prevStoragePath: string | undefined;
let tempStorageDir: string;

beforeAll(async () => {
  prevStoragePath = process.env.STORAGE_LOCAL_PATH;
  tempStorageDir = mkdtempSync(path.join(tmpdir(), 'lkps-export-ov-'));
  process.env.STORAGE_LOCAL_PATH = tempStorageDir;

  await runSeed(db);
  const [prodi] = await db.select({ id: prodiTable.id }).from(prodiTable).limit(1);
  prodiId = prodi!.id;
  await createTestUserRow({ id: 'kaprodi-export-ov', email: 'kaprodi-export-ov@test.local', name: 'Kaprodi Overview' });
  const user: SessionUser = {
    id: 'kaprodi-export-ov',
    name: 'Kaprodi Overview',
    email: 'kaprodi-export-ov@test.local',
    roles: ['kaprodi'],
    prodiId,
    dosenId: null,
    mustChangePassword: false,
  };
  getSessionUser.mockResolvedValue(user);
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

describe('getExportOverviewQuery', () => {
  it('returns progress across all 31 tables grouped into 6 criteria plus Identitas', async () => {
    const overview = await getExportOverviewQuery();
    expect(overview).not.toBeNull();
    expect(overview!.totalTables).toBe(31);
    expect(overview!.completeTables + overview!.incompleteTables).toBe(31);
    expect(overview!.criteria).toHaveLength(6);
    expect(overview!.criteria.reduce((sum, c) => sum + c.tables.length, 0)).toBe(31);
    expect(overview!.identitas.parts).toHaveLength(3);
    expect(overview!.criteria[0]!.exportHref).toBe('/api/export/kriteria/1');
    expect(overview!.criteria[0]!.tables[0]!.exportHref).toBe('/api/export/tabel/1a1');
  });
});
