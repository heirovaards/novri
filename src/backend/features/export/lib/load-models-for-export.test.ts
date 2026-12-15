import { inflateRawSync } from 'node:zlib';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { and, desc, eq } from 'drizzle-orm';
import ExcelJS from 'exceljs';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import type { SessionUser } from '@shared/types/session-user.type';
import { clearEntryTables } from '../../../../../tests/helpers/clear-entry-tables';
import { createTestUserRow } from '../../../../../tests/helpers/create-test-user-row';
import { getTestDb } from '../../../../../tests/helpers/get-test-db';
import { samplePdfBytes } from '../../../../../tests/helpers/sample-files';
import { runSeed } from '../../../db/seed/run-seed';
import { auditLogTable } from '../../../db/tables/audit-log.table';
import { cplPlTable } from '../../../db/tables/cpl-pl.table';
import { cplTable } from '../../../db/tables/cpl.table';
import { cpmkMkTable } from '../../../db/tables/cpmk-mk.table';
import { cpmkTable } from '../../../db/tables/cpmk.table';
import { dosenTable } from '../../../db/tables/dosen.table';
import { dosenYearTable } from '../../../db/tables/dosen-year.table';
import { evidenceLinkTable } from '../../../db/tables/evidence-link.table';
import { fileTable } from '../../../db/tables/file.table';
import { identitasPengusulTable } from '../../../db/tables/identitas-pengusul.table';
import { lkpsPeriodTable } from '../../../db/tables/lkps-period.table';
import { mahasiswaTable } from '../../../db/tables/mahasiswa.table';
import { mataKuliahTable } from '../../../db/tables/mata-kuliah.table';
import { mitraTable } from '../../../db/tables/mitra.table';
import { mkDosenTable } from '../../../db/tables/mk-dosen.table';
import { mkPlTable } from '../../../db/tables/mk-pl.table';
import { periodAttachmentTable } from '../../../db/tables/period-attachment.table';
import { periodSnapshotTable } from '../../../db/tables/period-snapshot.table';
import { prodiTable } from '../../../db/tables/prodi.table';
import { profilLulusanTable } from '../../../db/tables/profil-lulusan.table';
import { refOptionTable } from '../../../db/tables/ref-option.table';
import { tridharmaTable } from '../../../db/tables/tridharma.table';
import { userDosenTable } from '../../../db/tables/user-dosen.table';
import { getStorage } from '../../../storage/get-storage';
import { buildPeriodSnapshot } from '../../period/lib/build-period-snapshot';
import { getActivePeriodQuery } from '../../period/queries/get-active-period.query';
import { loadLatestSnapshot } from './load-latest-snapshot';
import { loadModelsForExport } from './load-models-for-export';

const { getSessionUser } = vi.hoisted(() => ({ getSessionUser: vi.fn() }));
vi.mock('../../../auth/get-session-user', () => ({ getSessionUser }));

const { exportTableHandler } = await import('../handlers/export-table.handler');
const { exportCriterionHandler } = await import('../handlers/export-criterion.handler');
const { exportFullHandler } = await import('../handlers/export-full.handler');
const { exportFullZipHandler } = await import('../handlers/export-full-zip.handler');

const db = getTestDb();
const USER_ID = 'kaprodi-snap-export';
let prodiId: string;
let storageRoot: string;
let previousStoragePath: string | undefined;
let originalProdiNama: string;
let originalPeringkatId: string | null = null;
let originalPeringkatLabel: string | null = null;

function actor(): SessionUser {
  return {
    id: USER_ID,
    name: 'Kaprodi Snapshot Export',
    email: `${USER_ID}@test.local`,
    roles: ['kaprodi'],
    prodiId,
    dosenId: null,
    mustChangePassword: false,
  };
}

async function loadWorkbookFromBytes(bytes: Buffer): Promise<ExcelJS.Workbook> {
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load(bytes as unknown as Parameters<typeof wb.xlsx.load>[0]);
  return wb;
}

function workbookContainsText(wb: ExcelJS.Workbook, needle: string): boolean {
  for (const ws of wb.worksheets) {
    let found = false;
    ws.eachRow((row) => {
      row.eachCell((cell) => {
        const val = cell.value;
        const text =
          val && typeof val === 'object' && 'text' in val
            ? String(val.text)
            : val == null
              ? ''
              : String(val);
        if (text.includes(needle)) found = true;
      });
    });
    if (found) return true;
  }
  return false;
}

function listZipEntries(zipBuffer: Buffer): Map<string, Buffer> {
  const entries = new Map<string, Buffer>();
  let offset = 0;

  while (offset < zipBuffer.length - 4) {
    if (zipBuffer.readUInt32LE(offset) !== 0x02014b50) {
      offset += 1;
      continue;
    }
    const compressionMethod = zipBuffer.readUInt16LE(offset + 10);
    const compressedSize = zipBuffer.readUInt32LE(offset + 20);
    const nameLen = zipBuffer.readUInt16LE(offset + 28);
    const extraLen = zipBuffer.readUInt16LE(offset + 30);
    const commentLen = zipBuffer.readUInt16LE(offset + 32);
    const localHeaderOffset = zipBuffer.readUInt32LE(offset + 42);
    const name = zipBuffer.subarray(offset + 46, offset + 46 + nameLen).toString('utf8');

    const localNameLen = zipBuffer.readUInt16LE(localHeaderOffset + 26);
    const localExtraLen = zipBuffer.readUInt16LE(localHeaderOffset + 28);
    const dataStart = localHeaderOffset + 30 + localNameLen + localExtraLen;
    const rawData = zipBuffer.subarray(dataStart, dataStart + compressedSize);
    const content = compressionMethod === 8 ? inflateRawSync(rawData) : Buffer.from(rawData);

    entries.set(name, content);
    offset += 46 + nameLen + extraLen + commentLen;
  }

  return entries;
}

beforeAll(async () => {
  previousStoragePath = process.env.STORAGE_LOCAL_PATH;
  storageRoot = await mkdtemp(path.join(tmpdir(), 'lkps-snap-export-'));
  process.env.STORAGE_LOCAL_PATH = storageRoot;

  await runSeed(db);
  const [prodi] = await db.select({ id: prodiTable.id, nama: prodiTable.nama }).from(prodiTable).limit(1);
  prodiId = prodi!.id;
  originalProdiNama = prodi!.nama;

  await createTestUserRow({ id: USER_ID, email: `${USER_ID}@test.local`, name: 'Kaprodi Snapshot Export' });
  getSessionUser.mockResolvedValue(actor());
});

afterAll(async () => {
  if (originalProdiNama) {
    await db.update(prodiTable).set({ nama: originalProdiNama }).where(eq(prodiTable.id, prodiId));
  }
  if (originalPeringkatId && originalPeringkatLabel) {
    await db.update(refOptionTable).set({ label: originalPeringkatLabel }).where(eq(refOptionTable.id, originalPeringkatId));
  }
  await db.delete(periodSnapshotTable);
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
  if (previousStoragePath === undefined) {
    delete process.env.STORAGE_LOCAL_PATH;
  } else {
    process.env.STORAGE_LOCAL_PATH = previousStoragePath;
  }
  await rm(storageRoot, { recursive: true, force: true });
});

describe('Snapshot-aware exports and loadModelsForExport', () => {
  it('streams stored immutable workbook on full export, deserializes snapshot models on table/criterion/ZIP with live evidence, and ignores post-lock master edits', async () => {
    const openPeriod = (await getActivePeriodQuery())!;
    expect(openPeriod.status).toBe('open');

    // Attach one live evidence PDF to a verified penelitian (Table 3.A.2) and one org_chart attachment.
    const evidenceKey = `${prodiId}/2026/12/snap-live-evidence.pdf`;
    const orgChartKey = `${prodiId}/2026/12/snap-live-orgchart.pdf`;
    await getStorage().put(evidenceKey, samplePdfBytes(), 'application/pdf');
    await getStorage().put(orgChartKey, samplePdfBytes(), 'application/pdf');

    const [evidenceFile] = await db
      .insert(fileTable)
      .values({
        prodiId,
        storageKey: evidenceKey,
        originalName: 'sk-penelitian-snap.pdf',
        mime: 'application/pdf',
        sizeBytes: samplePdfBytes().byteLength,
        sha256: 'snap-export-test-sha-evidence',
        uploadedBy: USER_ID,
      })
      .returning();

    const [orgFile] = await db
      .insert(fileTable)
      .values({
        prodiId,
        storageKey: orgChartKey,
        originalName: 'struktur-org-snap.pdf',
        mime: 'application/pdf',
        sizeBytes: samplePdfBytes().byteLength,
        sha256: 'snap-export-test-sha-org',
        uploadedBy: USER_ID,
      })
      .returning();

    const [verifiedPenelitian] = await db
      .select({ id: tridharmaTable.id, ownerDosenId: tridharmaTable.ownerDosenId })
      .from(tridharmaTable)
      .where(and(eq(tridharmaTable.kind, 'penelitian'), eq(tridharmaTable.status, 'verified')))
      .limit(1);
    expect(verifiedPenelitian).toBeDefined();
    expect(verifiedPenelitian!.ownerDosenId).not.toBeNull();

    await db.insert(evidenceLinkTable).values({
      entityType: 'tridharma',
      entityId: verifiedPenelitian!.id,
      slot: 'bukti',
      fileId: evidenceFile!.id,
    });
    await db
      .insert(periodAttachmentTable)
      .values({ periodId: openPeriod.id, kind: 'org_chart', fileId: orgFile!.id })
      .onConflictDoUpdate({
        target: [periodAttachmentTable.periodId, periodAttachmentTable.kind],
        set: { fileId: orgFile!.id },
      });

    // Capture the original dosen name and peringkat label before snapshotting.
    const [ketuaDosen] = await db
      .select({ id: dosenTable.id, nama: dosenTable.nama })
      .from(dosenTable)
      .where(eq(dosenTable.id, verifiedPenelitian!.ownerDosenId!))
      .limit(1);
    expect(ketuaDosen).toBeDefined();
    const originalDosenNama = ketuaDosen!.nama;

    const [identitasRow] = await db
      .select({ id: identitasPengusulTable.id, peringkatId: identitasPengusulTable.peringkatId })
      .from(identitasPengusulTable)
      .where(eq(identitasPengusulTable.periodId, openPeriod.id))
      .limit(1);
    if (identitasRow) {
      // Ensure Identitas Pengusul is verified so export-mode snapshot compilation includes its values.
      await db
        .update(identitasPengusulTable)
        .set({ status: 'verified' })
        .where(eq(identitasPengusulTable.id, identitasRow.id));
    }
    if (identitasRow?.peringkatId) {
      const [opt] = await db
        .select({ id: refOptionTable.id, label: refOptionTable.label })
        .from(refOptionTable)
        .where(eq(refOptionTable.id, identitasRow.peringkatId))
        .limit(1);
      if (opt) {
        originalPeringkatId = opt.id;
        originalPeringkatLabel = opt.label;
      }
    }

    // Build snapshot seq 1 and lock the period.
    const snap1 = await buildPeriodSnapshot(db, {
      prodiId,
      period: openPeriod,
      actor: { id: USER_ID, name: 'Kaprodi Snapshot Export' },
    });
    expect(snap1.seq).toBe(1);

    await db
      .update(lkpsPeriodTable)
      .set({ status: 'locked', lockedBy: USER_ID, lockedAt: new Date() })
      .where(eq(lkpsPeriodTable.id, openPeriod.id));

    const lockedPeriod = (await getActivePeriodQuery())!;
    expect(lockedPeriod.status).toBe('locked');

    // Mutate master data AFTER lock (FR-15 AC4: master data stays editable and must not alter locked exports).
    const mutatedDosenNama = '[DOSEN DIUBAH PASCA KUNCI]';
    await db.update(dosenTable).set({ nama: mutatedDosenNama }).where(eq(dosenTable.id, ketuaDosen!.id));
    if (originalPeringkatId) {
      await db
        .update(refOptionTable)
        .set({ label: 'PERINGKAT DIUBAH PASCA KUNCI' })
        .where(eq(refOptionTable.id, originalPeringkatId));
    }
    await db.update(prodiTable).set({ nama: 'Prodi Diubah Pasca Kunci' }).where(eq(prodiTable.id, prodiId));

    // 1. loadModelsForExport returns snapshot models + snapshotExportFileId and ignores master edits.
    const loadedFull = await loadModelsForExport(db, { prodiId, period: lockedPeriod, scope: { kind: 'full' } });
    expect(loadedFull.snapshotExportFileId).toBe(snap1.exportFileId);
    expect(loadedFull.models).toHaveLength(31);
    const table3a2Model = loadedFull.models.find((m) => m.code === '3.A.2')!;
    expect(JSON.stringify(table3a2Model)).toContain(originalDosenNama);
    expect(JSON.stringify(table3a2Model)).not.toContain(mutatedDosenNama);

    // 2. Full export streams the exact stored immutable workbook bytes directly from storage and logs audit.
    const storedBytes = await getStorage().get(snap1.storageKey);
    const fullRes = await exportFullHandler();
    expect(fullRes.status).toBe(200);
    const fullBytes = Buffer.from(await fullRes.arrayBuffer());
    expect(fullBytes.equals(storedBytes)).toBe(true);

    const [fullAudit] = await db
      .select()
      .from(auditLogTable)
      .where(and(eq(auditLogTable.action, 'export'), eq(auditLogTable.actorUserId, USER_ID)))
      .orderBy(desc(auditLogTable.at))
      .limit(1);
    expect(fullAudit).toBeDefined();
    expect(fullAudit!.meta).toEqual({ scope: 'full' });

    // 3. Single-table export deserializes snapshot model (no post-lock dosen edit) and preserves live evidence hyperlink.
    const tableRes = await exportTableHandler(new Request('http://localhost/api/export/tabel/3a2'), {
      params: Promise.resolve({ code: '3a2' }),
    });
    expect(tableRes.status).toBe(200);
    const tableWb = await loadWorkbookFromBytes(Buffer.from(await tableRes.arrayBuffer()));
    expect(workbookContainsText(tableWb, originalDosenNama)).toBe(true);
    expect(workbookContainsText(tableWb, mutatedDosenNama)).toBe(false);
    expect(workbookContainsText(tableWb, 'sk-penelitian-snap.pdf')).toBe(true);

    // 4. Criterion export deserializes snapshot models (no post-lock dosen edit).
    const criterionRes = await exportCriterionHandler(new Request('http://localhost/api/export/kriteria/3'), {
      params: Promise.resolve({ criterion: '3' }),
    });
    expect(criterionRes.status).toBe(200);
    const criterionWb = await loadWorkbookFromBytes(Buffer.from(await criterionRes.arrayBuffer()));
    expect(workbookContainsText(criterionWb, originalDosenNama)).toBe(true);
    expect(workbookContainsText(criterionWb, mutatedDosenNama)).toBe(false);

    // 5. Full ZIP export deserializes snapshot models AND resolves live evidence files + lampiran.
    const zipRes = await exportFullZipHandler();
    expect(zipRes.status).toBe(200);
    const zipEntries = listZipEntries(Buffer.from(await zipRes.arrayBuffer()));
    const zipNames = [...zipEntries.keys()];
    const zipWorkbookName = zipNames.find((name) => name.endsWith('.xlsx'))!;
    expect(zipWorkbookName).toBeDefined();

    const zipWb = await loadWorkbookFromBytes(zipEntries.get(zipWorkbookName)!);
    expect(workbookContainsText(zipWb, originalDosenNama)).toBe(true);
    expect(workbookContainsText(zipWb, mutatedDosenNama)).toBe(false);
    if (originalPeringkatLabel) {
      expect(workbookContainsText(zipWb, originalPeringkatLabel)).toBe(true);
      expect(workbookContainsText(zipWb, 'PERINGKAT DIUBAH PASCA KUNCI')).toBe(false);
    }
    expect(zipNames.some((name) => name.startsWith('bukti/3.A.2/') && name.endsWith('-sk-penelitian-snap.pdf'))).toBe(true);
    expect(zipNames).toContain('bukti/lampiran/struktur-org-snap.pdf');

    // 6. Newer snapshot (seq 2) takes precedence over seq 1 in loadLatestSnapshot.
    const snap2 = await buildPeriodSnapshot(db, {
      prodiId,
      period: lockedPeriod,
      actor: { id: USER_ID, name: 'Kaprodi Snapshot Export' },
    });
    expect(snap2.seq).toBe(2);

    const latest = await loadLatestSnapshot(db, lockedPeriod.id);
    expect(latest).not.toBeNull();
    expect(latest!.seq).toBe(2);
    expect(latest!.exportFileId).toBe(snap2.exportFileId);

    const loadedAfterSnap2 = await loadModelsForExport(db, { prodiId, period: lockedPeriod, scope: { kind: 'table', code: '3.A.2' } });
    expect(JSON.stringify(loadedAfterSnap2.models[0])).toContain(mutatedDosenNama);

    // 7. Missing stored workbook blob on disk falls back to rebuilding from snapshot models (not crashing).
    await getStorage().delete(snap2.storageKey);
    const fallbackBlobRes = await exportFullHandler();
    expect(fallbackBlobRes.status).toBe(200);
    const fallbackBlobWb = await loadWorkbookFromBytes(Buffer.from(await fallbackBlobRes.arrayBuffer()));
    expect(fallbackBlobWb.worksheets.length).toBeGreaterThanOrEqual(35);

    // 8. Fallback when a locked period has no snapshot row at all: compiles live cleanly.
    await db.delete(periodSnapshotTable).where(eq(periodSnapshotTable.periodId, lockedPeriod.id));
    expect(await loadLatestSnapshot(db, lockedPeriod.id)).toBeNull();

    const noSnapLoaded = await loadModelsForExport(db, { prodiId, period: lockedPeriod, scope: { kind: 'table', code: '3.A.2' } });
    expect(noSnapLoaded.snapshotExportFileId).toBeNull();
    expect(JSON.stringify(noSnapLoaded.models[0])).toContain(mutatedDosenNama);

    const noSnapFullRes = await exportFullHandler();
    expect(noSnapFullRes.status).toBe(200);
    const noSnapFullWb = await loadWorkbookFromBytes(Buffer.from(await noSnapFullRes.arrayBuffer()));
    expect(workbookContainsText(noSnapFullWb, mutatedDosenNama)).toBe(true);
  });
});
