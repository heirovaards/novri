import { inArray } from 'drizzle-orm';
import { formatAcademicYear } from '@shared/format/format-academic-year';
import { requireActorCapability } from '../../../auth/require-actor-capability';
import { db } from '../../../db/client';
import { fileTable } from '../../../db/tables/file.table';
import { buildEvidenceZip, type ZipEvidenceFile } from '../../../lkps/render/build-evidence-zip';
import { buildExportFilename } from '../../../lkps/render/build-export-filename';
import { buildLkpsWorkbook } from '../../../lkps/render/build-lkps-workbook';
import type { EvidenceZipEntry } from '../../../lkps/render/resolve-evidence-cell';
import { DomainError } from '../../../shared/domain-error';
import { getCurrentProdiId } from '../../../shared/get-current-prodi-id';
import { jsonErrorResponse } from '../../../shared/json-error-response';
import { getStorage } from '../../../storage/get-storage';
import { logAppEvent } from '../../audit/lib/log-app-event';
import { getActivePeriodQuery } from '../../period/queries/get-active-period.query';
import { loadModelsForExport } from '../lib/load-models-for-export';

function attachmentDisposition(filename: string): string {
  const ascii = filename.replace(/[^\x20-\x7e]/g, '_').replace(/["\\]/g, '_');
  return `attachment; filename="${ascii}"; filename*=UTF-8''${encodeURIComponent(filename)}`;
}

function sanitizeLampiranName(raw: string): string {
  const cleaned = raw
    .replace(/[<>:"/\\|?*\x00-\x1f]/g, '_')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/^\.+/, '');
  return cleaned.length > 0 ? cleaned : 'lampiran';
}

/** `GET /api/export/lengkap-zip` — streams a ZIP with the full workbook and all linked evidence / period attachments. */
export async function exportFullZipHandler(): Promise<Response> {
  try {
    const actor = await requireActorCapability('export.run');
    const prodiId = await getCurrentProdiId();

    const period = await getActivePeriodQuery();
    if (!period) throw new DomainError('NO_ACTIVE_PERIOD', 'Belum ada periode LKPS. Kaprodi perlu membuat periode terlebih dahulu.');

    const exportedAt = new Date();
    const tsAcademicYear = formatAcademicYear(period.ts.startYear);
    const loaded = await loadModelsForExport(db, { prodiId, period, scope: { kind: 'full' } });

    const collectedEntries: EvidenceZipEntry[] = [];
    const workbookBuffer = await buildLkpsWorkbook({
      models: loaded.models,
      identitas: loaded.identitas,
      scope: 'full',
      evidenceMode: 'zip',
      meta: {
        prodi: loaded.coverInfo.prodi,
        fakultas: loaded.coverInfo.fakultas,
        perguruanTinggi: loaded.coverInfo.perguruanTinggi,
        tsLabel: `TS ${tsAcademicYear}`,
        exportedAt,
        exportedBy: actor.name,
        orgChart: loaded.coverInfo.orgChart,
      },
      onZipEntry: (entry) => collectedEntries.push(entry),
    });

    const referencedIds = [...new Set(collectedEntries.map((entry) => entry.fileId))];
    const storageKeyById = new Map<string, string>();
    if (referencedIds.length > 0) {
      const fileRows = await db
        .select({ id: fileTable.id, storageKey: fileTable.storageKey })
        .from(fileTable)
        .where(inArray(fileTable.id, referencedIds));
      for (const row of fileRows) {
        storageKeyById.set(row.id, row.storageKey);
      }
    }

    const zipFiles: ZipEvidenceFile[] = collectedEntries.map((entry) => ({
      fileId: entry.fileId,
      originalName: entry.originalName,
      storageKey: storageKeyById.get(entry.fileId) ?? '',
      zipPath: entry.zipPath,
    }));

    // Ensure every period attachment is present under `bukti/lampiran/`, even if not already emitted by a sheet cell.
    const existingPaths = new Set(zipFiles.map((file) => file.zipPath));
    for (const attachment of loaded.periodAttachments) {
      const zipPath = `bukti/lampiran/${sanitizeLampiranName(attachment.originalName)}`;
      if (existingPaths.has(zipPath)) continue;
      existingPaths.add(zipPath);
      zipFiles.push({
        fileId: attachment.fileId,
        originalName: attachment.originalName,
        storageKey: attachment.storageKey,
        zipPath,
      });
    }

    await logAppEvent(db, {
      action: 'export',
      actorUserId: actor.id,
      entityType: 'lkps_period',
      entityId: period.id,
      prodiId,
      meta: { scope: 'full_zip' },
    });

    const workbookFilename = buildExportFilename({
      prodi: loaded.coverInfo.prodi,
      tsLabel: tsAcademicYear,
      scope: 'Lengkap',
      date: exportedAt,
      ext: 'xlsx',
    });
    const zipFilename = buildExportFilename({
      prodi: loaded.coverInfo.prodi,
      tsLabel: tsAcademicYear,
      scope: 'Lengkap + Bukti',
      date: exportedAt,
      ext: 'zip',
    });

    const stream = buildEvidenceZip({
      workbookFilename,
      workbookBuffer,
      files: zipFiles,
      storage: getStorage(),
    });

    return new Response(stream, {
      headers: {
        'Content-Type': 'application/zip',
        'Content-Disposition': attachmentDisposition(zipFilename),
        'X-Content-Type-Options': 'nosniff',
        'Cache-Control': 'private, no-store',
      },
    });
  } catch (error) {
    return jsonErrorResponse(error);
  }
}
