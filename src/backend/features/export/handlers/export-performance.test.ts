import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { performance } from 'node:perf_hooks';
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
import { periodAttachmentTable } from '../../../db/tables/period-attachment.table';
import { prodiTable } from '../../../db/tables/prodi.table';
import { profilLulusanTable } from '../../../db/tables/profil-lulusan.table';
import { userDosenTable } from '../../../db/tables/user-dosen.table';

const { getSessionUser } = vi.hoisted(() => ({ getSessionUser: vi.fn() }));
vi.mock('../../../auth/get-session-user', () => ({ getSessionUser }));

const { exportFullHandler } = await import('./export-full.handler');

const db = getTestDb();
let storageRoot: string;

beforeAll(async () => {
  storageRoot = await mkdtemp(path.join(tmpdir(), 'lkps-export-perf-'));
  process.env.STORAGE_LOCAL_PATH = storageRoot;

  await runSeed(db, { volume: 'reference' });
  const [prodi] = await db.select({ id: prodiTable.id }).from(prodiTable).limit(1);
  await createTestUserRow({ id: 'kaprodi-export-perf', email: 'kaprodi-export-perf@test.local', name: 'Kaprodi Perf' });
  const user: SessionUser = {
    id: 'kaprodi-export-perf',
    name: 'Kaprodi Perf',
    email: 'kaprodi-export-perf@test.local',
    roles: ['kaprodi'],
    prodiId: prodi!.id,
    dosenId: null,
    mustChangePassword: false,
  };
  getSessionUser.mockResolvedValue(user);
}, 30_000);

afterAll(async () => {
  await db.delete(periodAttachmentTable);
  await db.delete(evidenceLinkTable);
  await db.delete(fileTable);
  await clearEntryTables();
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
  await rm(storageRoot, { recursive: true, force: true });
}, 30_000);

describe('Full Excel export performance at reference volume', () => {
  it('completes the full LKPS export under 10 seconds (PRD §12)', async () => {
    const start = performance.now();
    const response = await exportFullHandler();
    const bytes = await response.arrayBuffer();
    const elapsedMs = performance.now() - start;

    expect(response.status).toBe(200);
    expect(bytes.byteLength).toBeGreaterThan(50_000);
    expect(elapsedMs, `full export took ${Math.round(elapsedMs)} ms`).toBeLessThan(10_000);
  }, 20_000);
});
