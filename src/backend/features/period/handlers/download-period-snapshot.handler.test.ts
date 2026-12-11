import { mkdir, mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type { SessionUser } from '@shared/types/session-user.type';
import { clearEntryTables } from '../../../../../tests/helpers/clear-entry-tables';
import { createTestUserRow } from '../../../../../tests/helpers/create-test-user-row';
import { getTestDb } from '../../../../../tests/helpers/get-test-db';
import { seedAcademicYears } from '../../../db/seed/seed-academic-years';
import { seedOrganisation } from '../../../db/seed/seed-organisation';
import { academicYearTable } from '../../../db/tables/academic-year.table';
import { fileTable } from '../../../db/tables/file.table';
import { lkpsPeriodTable } from '../../../db/tables/lkps-period.table';
import { prodiTable } from '../../../db/tables/prodi.table';
import { buildPeriodSnapshot } from '../lib/build-period-snapshot';
import { resolvePeriodYears } from '../lib/resolve-period-years';

const { getSessionUser } = vi.hoisted(() => ({ getSessionUser: vi.fn() }));
vi.mock('../../../auth/get-session-user', () => ({ getSessionUser }));

const { downloadPeriodSnapshotHandler } = await import('./download-period-snapshot.handler');

const db = getTestDb();

function makeUser(id: string, prodiId: string, roles: SessionUser['roles']): SessionUser {
  return { id, name: 'Test Actor', email: `${id}@test.local`, roles, prodiId, dosenId: null, mustChangePassword: false };
}

describe('downloadPeriodSnapshotHandler', () => {
  let prodiId: string;
  let tsYearId: string;
  let kaprodiId: string;
  let adminSistemId: string;
  let adminProdiId: string;
  let dtprId: string;
  let storageRoot: string;
  let previousStoragePath: string | undefined;

  beforeAll(async () => {
    previousStoragePath = process.env.STORAGE_LOCAL_PATH;
    storageRoot = await mkdtemp(path.join(tmpdir(), 'lkps-download-snapshot-'));
    process.env.STORAGE_LOCAL_PATH = storageRoot;

    await seedOrganisation(db);
    await seedAcademicYears(db);

    const [prodi] = await db.select({ id: prodiTable.id }).from(prodiTable).where(eq(prodiTable.kode, 'SI')).limit(1);
    prodiId = prodi!.id;
    const [year] = await db.select({ id: academicYearTable.id }).from(academicYearTable).where(eq(academicYearTable.startYear, 2025)).limit(1);
    tsYearId = year!.id;

    kaprodiId = await createTestUserRow({ name: 'Kaprodi Download' });
    adminSistemId = await createTestUserRow({ name: 'Admin Sistem Download' });
    adminProdiId = await createTestUserRow({ name: 'Admin Prodi Download' });
    dtprId = await createTestUserRow({ name: 'DTPR Download' });
  });

  beforeEach(async () => {
    await clearEntryTables();
    await db.delete(fileTable);
    await rm(storageRoot, { recursive: true, force: true });
    await mkdir(storageRoot, { recursive: true });
  });

  afterAll(async () => {
    await clearEntryTables();
    await db.delete(fileTable);
    await rm(storageRoot, { recursive: true, force: true });
    if (previousStoragePath === undefined) {
      delete process.env.STORAGE_LOCAL_PATH;
    } else {
      process.env.STORAGE_LOCAL_PATH = previousStoragePath;
    }
  });

  it('streams the stored snapshot workbook for roles with period.view (kaprodi, admin_sistem, admin_prodi)', async () => {
    const [period] = await db
      .insert(lkpsPeriodTable)
      .values({ prodiId, tsYearId, status: 'open', createdBy: kaprodiId })
      .returning();
    const resolved = await resolvePeriodYears(db, period!);
    const snapshot = await buildPeriodSnapshot(db, {
      prodiId,
      period: resolved,
      actor: { id: kaprodiId, name: 'Kaprodi Download' },
    });

    for (const [id, role] of [
      [kaprodiId, 'kaprodi'],
      [adminSistemId, 'admin_sistem'],
      [adminProdiId, 'admin_prodi'],
    ] as const) {
      getSessionUser.mockResolvedValue(makeUser(id, prodiId, [role]));
      const res = await downloadPeriodSnapshotHandler(
        new Request(`http://localhost/api/periode/${period!.id}/snapshot/${snapshot.seq}`),
        { params: Promise.resolve({ periodId: period!.id, seq: String(snapshot.seq) }) },
      );

      expect(res.status).toBe(200);
      expect(res.headers.get('content-type')).toBe('application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
      expect(res.headers.get('content-disposition')).toContain('attachment;');
      expect(res.headers.get('x-content-type-options')).toBe('nosniff');
      expect(res.headers.get('cache-control')).toBe('private, no-store');
      const body = await res.arrayBuffer();
      expect(body.byteLength).toBeGreaterThan(0);
    }
  });

  it('returns 401 when unauthenticated and 403 for roles without period.view (dtpr/dosen)', async () => {
    const [period] = await db
      .insert(lkpsPeriodTable)
      .values({ prodiId, tsYearId, status: 'open', createdBy: kaprodiId })
      .returning();

    getSessionUser.mockResolvedValue(null);
    const unauth = await downloadPeriodSnapshotHandler(
      new Request(`http://localhost/api/periode/${period!.id}/snapshot/1`),
      { params: Promise.resolve({ periodId: period!.id, seq: '1' }) },
    );
    expect(unauth.status).toBe(401);

    getSessionUser.mockResolvedValue(makeUser(dtprId, prodiId, ['dtpr']));
    const forbidden = await downloadPeriodSnapshotHandler(
      new Request(`http://localhost/api/periode/${period!.id}/snapshot/1`),
      { params: Promise.resolve({ periodId: period!.id, seq: '1' }) },
    );
    expect(forbidden.status).toBe(403);
  });

  it('returns 400 on invalid periodId or seq and 404 when snapshot does not exist', async () => {
    getSessionUser.mockResolvedValue(makeUser(kaprodiId, prodiId, ['kaprodi']));

    const badPeriod = await downloadPeriodSnapshotHandler(
      new Request('http://localhost/api/periode/not-a-uuid/snapshot/1'),
      { params: Promise.resolve({ periodId: 'not-a-uuid', seq: '1' }) },
    );
    expect(badPeriod.status).toBe(400);

    const badSeq = await downloadPeriodSnapshotHandler(
      new Request(`http://localhost/api/periode/${crypto.randomUUID()}/snapshot/0`),
      { params: Promise.resolve({ periodId: crypto.randomUUID(), seq: '0' }) },
    );
    expect(badSeq.status).toBe(400);

    const missing = await downloadPeriodSnapshotHandler(
      new Request(`http://localhost/api/periode/${crypto.randomUUID()}/snapshot/99`),
      { params: Promise.resolve({ periodId: crypto.randomUUID(), seq: '99' }) },
    );
    expect(missing.status).toBe(404);
  });
});
