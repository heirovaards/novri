import { mkdir, mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import ExcelJS from 'exceljs';
import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { PeriodSnapshotPayload } from '@shared/types/period-snapshot.type';
import { clearEntryTables } from '../../../../../tests/helpers/clear-entry-tables';
import { createTestUserRow } from '../../../../../tests/helpers/create-test-user-row';
import { getTestDb } from '../../../../../tests/helpers/get-test-db';
import { seedAcademicYears } from '../../../db/seed/seed-academic-years';
import { seedOrganisation } from '../../../db/seed/seed-organisation';
import { academicYearTable } from '../../../db/tables/academic-year.table';
import { fileTable } from '../../../db/tables/file.table';
import { lkpsPeriodTable } from '../../../db/tables/lkps-period.table';
import { periodSnapshotTable } from '../../../db/tables/period-snapshot.table';
import { prodiTable } from '../../../db/tables/prodi.table';
import { lkpsTableRegistry } from '../../../lkps/registry/lkps-table-registry';
import { getStorage } from '../../../storage/get-storage';
import { buildPeriodSnapshot } from './build-period-snapshot';
import { resolvePeriodYears } from './resolve-period-years';

const db = getTestDb();

describe('buildPeriodSnapshot', () => {
  let prodiId: string;
  let tsYearId: string;
  let kaprodiId: string;
  let storageRoot: string;
  let previousStoragePath: string | undefined;

  beforeAll(async () => {
    previousStoragePath = process.env.STORAGE_LOCAL_PATH;
    storageRoot = await mkdtemp(path.join(tmpdir(), 'lkps-build-snapshot-'));
    process.env.STORAGE_LOCAL_PATH = storageRoot;

    await seedOrganisation(db);
    await seedAcademicYears(db);

    const [prodi] = await db.select({ id: prodiTable.id }).from(prodiTable).where(eq(prodiTable.kode, 'SI')).limit(1);
    prodiId = prodi!.id;
    const [year] = await db.select({ id: academicYearTable.id }).from(academicYearTable).where(eq(academicYearTable.startYear, 2025)).limit(1);
    tsYearId = year!.id;
    kaprodiId = await createTestUserRow({ name: 'Kaprodi Snapshot Builder' });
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

  it('produces 31 table models, Identitas, a readable workbook at the expected key, and increments seq', async () => {
    const [periodRow] = await db
      .insert(lkpsPeriodTable)
      .values({ prodiId, tsYearId, status: 'open', createdBy: kaprodiId })
      .returning();
    const resolved = await resolvePeriodYears(db, periodRow!);

    const first = await buildPeriodSnapshot(db, {
      prodiId,
      period: resolved,
      actor: { id: kaprodiId, name: 'Kaprodi Snapshot Builder' },
    });

    expect(first.seq).toBe(1);
    expect(first.storageKey).toBe(`${prodiId}/snapshots/${resolved.id}/1.xlsx`);
    expect(first.payload.version).toBe(1);
    expect(first.payload.tables).toHaveLength(lkpsTableRegistry.length);
    expect(first.payload.tables).toHaveLength(31);
    expect(first.payload.identitas.pengusul.code).toBe('Identitas');
    expect(first.payload.identitas.daftarPs.code).toBe('Daftar PS');
    expect(first.payload.identitas.timPenyusun.code).toBe('Tim Penyusun');
    expect(first.payload.identitasStatus.parts).toHaveLength(3);
    expect(first.payload.summary.totalTables).toBe(31);

    // Stored workbook bytes must parse cleanly as an ExcelJS workbook with Sampul, Identitas, 31 tables, and Ringkasan.
    const storedBytes = await getStorage().get(first.storageKey);
    const workbook = new ExcelJS.Workbook();
    await workbook.xlsx.load(storedBytes as unknown as Parameters<typeof workbook.xlsx.load>[0]);
    const sheetNames = workbook.worksheets.map((ws) => ws.name);
    expect(sheetNames[0]).toBe('Sampul');
    expect(sheetNames.slice(1, 4)).toEqual(['Identitas', 'Daftar PS', 'Tim Penyusun']);
    expect(sheetNames.at(-1)).toBe('Ringkasan');
    expect(sheetNames).toHaveLength(36);

    // Persisted `period_snapshot` row carries the JSONB payload and FK to `file`.
    const [storedSnapshot] = await db.select().from(periodSnapshotTable).where(eq(periodSnapshotTable.id, first.id)).limit(1);
    expect(storedSnapshot?.seq).toBe(1);
    expect(storedSnapshot?.exportFileId).toBe(first.exportFileId);
    const savedPayload = storedSnapshot?.compiled as PeriodSnapshotPayload;
    expect(savedPayload.tables).toHaveLength(31);

    // A second snapshot for the same period increments `seq` to 2 without overwriting seq 1.
    const second = await buildPeriodSnapshot(db, {
      prodiId,
      period: resolved,
      actor: { id: kaprodiId, name: 'Kaprodi Snapshot Builder' },
    });
    expect(second.seq).toBe(2);

    const allSnapshots = await db.select({ seq: periodSnapshotTable.seq }).from(periodSnapshotTable).where(eq(periodSnapshotTable.periodId, resolved.id));
    expect(allSnapshots.map((s) => s.seq).sort((a, b) => a - b)).toEqual([1, 2]);
  });
});
