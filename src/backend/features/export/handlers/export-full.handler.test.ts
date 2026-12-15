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
import { mahasiswaTable } from '../../../db/tables/mahasiswa.table';
import { mataKuliahTable } from '../../../db/tables/mata-kuliah.table';
import { mitraTable } from '../../../db/tables/mitra.table';
import { mkDosenTable } from '../../../db/tables/mk-dosen.table';
import { mkPlTable } from '../../../db/tables/mk-pl.table';
import { periodAttachmentTable } from '../../../db/tables/period-attachment.table';
import { prodiTable } from '../../../db/tables/prodi.table';
import { profilLulusanTable } from '../../../db/tables/profil-lulusan.table';
import { tridharmaTable } from '../../../db/tables/tridharma.table';
import { userDosenTable } from '../../../db/tables/user-dosen.table';
import { compileTable } from '../../../lkps/compilers/compile-table';
import { lkpsTableRegistry } from '../../../lkps/registry/lkps-table-registry';
import { getStorage } from '../../../storage/get-storage';
import { getActivePeriodQuery } from '../../period/queries/get-active-period.query';

const { getSessionUser } = vi.hoisted(() => ({ getSessionUser: vi.fn() }));
vi.mock('../../../auth/get-session-user', () => ({ getSessionUser }));

const { exportTableHandler } = await import('./export-table.handler');
const { exportCriterionHandler } = await import('./export-criterion.handler');
const { exportFullHandler } = await import('./export-full.handler');
const { exportFullZipHandler } = await import('./export-full-zip.handler');

const db = getTestDb();
let prodiId: string;
let storageRoot: string;

function actor(id: string, roles: SessionUser['roles']): SessionUser {
  return { id, name: `User ${id}`, email: `${id}@test.local`, roles, prodiId, dosenId: null, mustChangePassword: false };
}

async function loadWorkbookFromResponse(response: Response): Promise<ExcelJS.Workbook> {
  const bytes = Buffer.from(await response.arrayBuffer());
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load(bytes as unknown as Parameters<typeof wb.xlsx.load>[0]);
  return wb;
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

function rawCellValue(value: ExcelJS.CellValue): string | number | null {
  if (value === null || typeof value === 'undefined') return null;
  if (typeof value === 'object' && 'text' in value) return String(value.text);
  if (typeof value === 'number' || typeof value === 'string') return value;
  return String(value);
}

beforeAll(async () => {
  storageRoot = await mkdtemp(path.join(tmpdir(), 'lkps-export-int-'));
  process.env.STORAGE_LOCAL_PATH = storageRoot;

  await runSeed(db);
  const [prodi] = await db.select({ id: prodiTable.id }).from(prodiTable).limit(1);
  prodiId = prodi!.id;

  await createTestUserRow({ id: 'kaprodi-export-int', email: 'kaprodi-export-int@test.local', name: 'Kaprodi Export' });
  await createTestUserRow({ id: 'dtpr-export-int', email: 'dtpr-export-int@test.local', name: 'DTPR Export' });
  getSessionUser.mockResolvedValue(actor('kaprodi-export-int', ['kaprodi']));
});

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
});

describe('Excel export handlers integration', () => {
  it('exports all 31 official tables and matches compiled title, header text, row count, and footer values', async () => {
    getSessionUser.mockResolvedValue(actor('kaprodi-export-int', ['kaprodi']));
    const period = (await getActivePeriodQuery())!;

    for (const def of lkpsTableRegistry) {
      const model = await compileTable(db, def.code, { prodiId, period, mode: 'export' });
      const response = await exportTableHandler(new Request(`http://localhost/api/export/tabel/${def.slug}`), {
        params: Promise.resolve({ code: def.slug }),
      });

      expect(response.status, `table ${def.code}`).toBe(200);
      expect(response.headers.get('content-disposition')).toContain(`Tabel ${def.code}`);

      const wb = await loadWorkbookFromResponse(response);
      const ws = wb.getWorksheet(def.code);
      expect(ws, `worksheet ${def.code}`).toBeDefined();

      // Row 1 is always the exact instrument title
      expect(ws!.getCell(1, 1).value).toBe(model.title);

      // Determine where headers/body/footer start using the deterministic row layout
      let rowCursor = 2;
      if (model.status !== 'complete') {
        expect(String(ws!.getCell(rowCursor, 1).value)).toMatch(/^BELUM LENGKAP: \d+ entri belum terverifikasi, \d+ entri tanpa bukti$/);
        rowCursor += 1;
      }
      if (model.preamble && model.preamble.length > 0) {
        rowCursor += model.preamble.length;
      }
      if (model.header.length > 0) {
        expect(ws!.getCell(rowCursor, 1).value).toBe(model.header[0]![0]!.label);
        rowCursor += model.header.length;
        if (def.code !== '6') {
          expect(ws!.getCell(rowCursor, 1).value).toBe('(1)');
          rowCursor += 1;
        }
      }

      const bodyStart = rowCursor;
      rowCursor += model.rows.length;

      // Verify first body row's first cell when non-empty
      if (model.rows.length > 0) {
        const firstCell = model.rows[0]!.cells[0]!;
        if (firstCell.v !== null && firstCell.v !== '' && firstCell.kind !== 'evidence') {
          const expected = firstCell.kind === 'money_juta' ? Number(firstCell.v) / 1_000_000 : firstCell.v;
          expect(ws!.getCell(bodyStart, 1).value, `body row 1 of ${def.code}`).toBe(expected);
        }
      }

      // Verify first footer label and one computed value (no formulas)
      if (model.footer.length > 0) {
        const firstFooter = model.footer[0]!;
        expect(ws!.getCell(rowCursor, 1).value, `footer label of ${def.code}`).toBe(firstFooter.label);
        let col = firstFooter.labelColSpan + 1;
        for (const footerCell of firstFooter.cells) {
          if (footerCell.v !== null && footerCell.v !== '' && footerCell.kind !== 'evidence') {
            const expected = footerCell.kind === 'money_juta' ? Number(footerCell.v) / 1_000_000 : footerCell.v;
            const actualCell = ws!.getCell(rowCursor, col);
            expect(actualCell.formula, `no formula in ${def.code} footer`).toBeUndefined();
            expect(actualCell.value, `footer value of ${def.code} col ${col}`).toBe(expected);
            break;
          }
          col += footerCell.colSpan ?? 1;
        }
      }
    }
  });

  it('proves FR-12 AC7 parity between preview model and exported cells for 1.A.4, 2.C, and 3.A.2', async () => {
    getSessionUser.mockResolvedValue(actor('kaprodi-export-int', ['kaprodi']));
    const period = (await getActivePeriodQuery())!;

    for (const code of ['1.A.4', '2.C', '3.A.2'] as const) {
      const def = lkpsTableRegistry.find((item) => item.code === code)!;
      const previewModel = await compileTable(db, code, { prodiId, period, mode: 'preview' });
      const exportModel = await compileTable(db, code, { prodiId, period, mode: 'export' });

      const response = await exportTableHandler(new Request(`http://localhost/api/export/tabel/${def.slug}`), {
        params: Promise.resolve({ code: def.slug }),
      });
      const wb = await loadWorkbookFromResponse(response);
      const ws = wb.getWorksheet(code)!;

      // Preview and export must agree on headers, footers (both computed from verified rows only), and verified rows
      expect(exportModel.header).toEqual(previewModel.header);
      expect(exportModel.footer).toEqual(previewModel.footer);

      let rowCursor = 2;
      if (exportModel.status !== 'complete') rowCursor += 1;
      if (exportModel.preamble?.length) rowCursor += exportModel.preamble.length;
      if (exportModel.header.length > 0) {
        rowCursor += exportModel.header.length + 1; // +1 for column-number row
      }

      // Every exported body row's cells match the compiled model cell-for-cell
      for (const bodyRow of exportModel.rows) {
        let col = 1;
        for (const cell of bodyRow.cells) {
          const actual = rawCellValue(ws.getCell(rowCursor, col).value);
          if (cell.v === null || cell.v === '') {
            expect(actual, `${code} r${rowCursor}c${col}`).toBeNull();
          } else if (cell.kind === 'money_juta') {
            expect(actual, `${code} r${rowCursor}c${col}`).toBeCloseTo(Number(cell.v) / 1_000_000, 6);
          } else if (cell.kind === 'evidence') {
            expect(actual, `${code} r${rowCursor}c${col}`).toBe(cell.evidence?.map((e) => e.name).join('\n') ?? '');
          } else if (cell.kind === 'check') {
            expect(actual, `${code} r${rowCursor}c${col}`).toBe('√');
          } else {
            expect(actual, `${code} r${rowCursor}c${col}`).toBe(cell.v);
          }
          col += cell.colSpan ?? 1;
        }
        rowCursor += 1;
      }

      // Every footer row matches previewModel.footer verbatim
      for (const footerRow of previewModel.footer) {
        expect(ws.getCell(rowCursor, 1).value).toBe(footerRow.label);
        let col = footerRow.labelColSpan + 1;
        for (const cell of footerRow.cells) {
          const actual = rawCellValue(ws.getCell(rowCursor, col).value);
          if (cell.v === null || cell.v === '') {
            expect(actual).toBeNull();
          } else if (cell.kind === 'money_juta') {
            expect(actual).toBeCloseTo(Number(cell.v) / 1_000_000, 6);
          } else {
            expect(actual).toBe(cell.v);
          }
          col += cell.colSpan ?? 1;
        }
        rowCursor += 1;
      }
    }
  });

  it('produces the full workbook in exact TRD §18 sheet order and logs an export audit event', async () => {
    getSessionUser.mockResolvedValue(actor('kaprodi-export-int', ['kaprodi']));
    const response = await exportFullHandler();

    expect(response.status).toBe(200);
    expect(response.headers.get('content-disposition')).toMatch(/LKPS - Sistem Informasi - TS 2025-2026 - Lengkap - \d{4}-\d{2}-\d{2}\.xlsx/);

    const wb = await loadWorkbookFromResponse(response);
    const expectedSheetOrder = ['Sampul', 'Identitas', 'Daftar PS', 'Tim Penyusun', ...lkpsTableRegistry.map((d) => d.code), 'Ringkasan'];
    expect(wb.worksheets.map((ws) => ws.name)).toEqual(expectedSheetOrder);

    const [auditRow] = await db
      .select()
      .from(auditLogTable)
      .where(and(eq(auditLogTable.action, 'export'), eq(auditLogTable.actorUserId, 'kaprodi-export-int')))
      .orderBy(desc(auditLogTable.at))
      .limit(1);

    expect(auditRow).toBeDefined();
    expect(auditRow!.meta).toEqual({ scope: 'full' });
  });

  it('streams the full ZIP with workbook, bukti/ paths, lampiran, and _tidak-ditemukan.txt for missing blobs', async () => {
    getSessionUser.mockResolvedValue(actor('kaprodi-export-int', ['kaprodi']));
    const period = (await getActivePeriodQuery())!;

    // Upload one real PDF and one DB-only file whose blob is missing on disk
    const realKey = `${prodiId}/2026/12/export-real.pdf`;
    await getStorage().put(realKey, samplePdfBytes(), 'application/pdf');
    const orgKey = `${prodiId}/2026/12/export-org.pdf`;
    await getStorage().put(orgKey, samplePdfBytes(), 'application/pdf');

    const [realFile] = await db
      .insert(fileTable)
      .values({
        prodiId,
        storageKey: realKey,
        originalName: 'sk-penelitian.pdf',
        mime: 'application/pdf',
        sizeBytes: samplePdfBytes().byteLength,
        sha256: 'export-test-sha-real',
        uploadedBy: 'kaprodi-export-int',
      })
      .returning();

    const [missingFile] = await db
      .insert(fileTable)
      .values({
        prodiId,
        storageKey: `${prodiId}/2026/12/does-not-exist.pdf`,
        originalName: 'hilang-penelitian.pdf',
        mime: 'application/pdf',
        sizeBytes: 123,
        sha256: 'export-test-sha-missing',
        uploadedBy: 'kaprodi-export-int',
      })
      .returning();

    const [orgFile] = await db
      .insert(fileTable)
      .values({
        prodiId,
        storageKey: orgKey,
        originalName: 'struktur-org.pdf',
        mime: 'application/pdf',
        sizeBytes: samplePdfBytes().byteLength,
        sha256: 'export-test-sha-org',
        uploadedBy: 'kaprodi-export-int',
      })
      .returning();

    const [verifiedPenelitian] = await db
      .select({ id: tridharmaTable.id })
      .from(tridharmaTable)
      .where(and(eq(tridharmaTable.kind, 'penelitian'), eq(tridharmaTable.status, 'verified')))
      .limit(1);

    expect(verifiedPenelitian).toBeDefined();

    await db.insert(evidenceLinkTable).values([
      { entityType: 'tridharma', entityId: verifiedPenelitian!.id, slot: 'bukti', fileId: realFile!.id },
      { entityType: 'tridharma', entityId: verifiedPenelitian!.id, slot: 'bukti', fileId: missingFile!.id },
    ]);

    await db
      .insert(periodAttachmentTable)
      .values({ periodId: period.id, kind: 'org_chart', fileId: orgFile!.id })
      .onConflictDoUpdate({
        target: [periodAttachmentTable.periodId, periodAttachmentTable.kind],
        set: { fileId: orgFile!.id },
      });

    const response = await exportFullZipHandler();
    expect(response.status).toBe(200);
    expect(response.headers.get('content-type')).toBe('application/zip');

    const zipBytes = Buffer.from(await response.arrayBuffer());
    const entries = listZipEntries(zipBytes);
    const names = [...entries.keys()];

    const workbookName = names.find((name) => name.endsWith('.xlsx'));
    expect(workbookName).toMatch(/^LKPS - Sistem Informasi - TS 2025-2026 - Lengkap - \d{4}-\d{2}-\d{2}\.xlsx$/);
    expect(names.some((name) => name.startsWith('bukti/3.A.2/') && name.endsWith('-sk-penelitian.pdf'))).toBe(true);
    expect(names).toContain('bukti/lampiran/struktur-org.pdf');
    expect(names).toContain('bukti/_tidak-ditemukan.txt');
    expect(entries.get('bukti/_tidak-ditemukan.txt')?.toString('utf8')).toContain('hilang-penelitian.pdf');

    const [auditRow] = await db
      .select()
      .from(auditLogTable)
      .where(and(eq(auditLogTable.action, 'export'), eq(auditLogTable.actorUserId, 'kaprodi-export-int')))
      .orderBy(desc(auditLogTable.at))
      .limit(1);
    expect(auditRow!.meta).toEqual({ scope: 'full_zip' });
  });

  it('allows DTPR to export (PRD §5 D-21), rejects a roleless session with 403 and invalid criterion with 400', async () => {
    getSessionUser.mockResolvedValue(actor('dtpr-export-int', ['dtpr']));
    expect((await exportFullHandler()).status).toBe(200);

    getSessionUser.mockResolvedValue(actor('dtpr-export-int', []));
    const resFull = await exportFullHandler();
    expect(resFull.status).toBe(403);

    const resTable = await exportTableHandler(new Request('http://localhost/api/export/tabel/1a4'), {
      params: Promise.resolve({ code: '1a4' }),
    });
    expect(resTable.status).toBe(403);

    const resZip = await exportFullZipHandler();
    expect(resZip.status).toBe(403);

    getSessionUser.mockResolvedValue(actor('kaprodi-export-int', ['kaprodi']));
    const resInvalidCriterion = await exportCriterionHandler(new Request('http://localhost/api/export/kriteria/9'), {
      params: Promise.resolve({ criterion: '9' }),
    });
    expect(resInvalidCriterion.status).toBe(400);
  });
});
