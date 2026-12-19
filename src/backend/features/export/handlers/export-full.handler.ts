import { and, eq } from 'drizzle-orm';
import { formatAcademicYear } from '@shared/format/format-academic-year';
import { requireActorCapability } from '../../../auth/require-actor-capability';
import { db } from '../../../db/client';
import { fileTable } from '../../../db/tables/file.table';
import { buildExportFilename } from '../../../lkps/render/build-export-filename';
import { buildLkpsWorkbook } from '../../../lkps/render/build-lkps-workbook';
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

async function readStoredSnapshotWorkbook(prodiId: string, exportFileId: string): Promise<Buffer | null> {
  const [fileRow] = await db
    .select({ storageKey: fileTable.storageKey })
    .from(fileTable)
    .where(and(eq(fileTable.id, exportFileId), eq(fileTable.prodiId, prodiId)))
    .limit(1);

  if (!fileRow) return null;

  try {
    return await getStorage().get(fileRow.storageKey);
  } catch (error) {
    if ((error as NodeJS.ErrnoException)?.code === 'ENOENT') return null;
    throw error;
  }
}

/**
 * `GET /api/export/lengkap` — exports the complete LKPS workbook (`.xlsx`) with Sampul, Identitas,
 * 31 tables and Ringkasan. When the active period is locked and its latest snapshot stored a
 * workbook file, streams those immutable bytes directly instead of re-rendering.
 */
export async function exportFullHandler(): Promise<Response> {
  try {
    const actor = await requireActorCapability('export.run');
    const prodiId = await getCurrentProdiId();

    const period = await getActivePeriodQuery();
    if (!period) throw new DomainError('NO_ACTIVE_PERIOD', 'Belum ada periode LKPS. Kaprodi perlu membuat periode terlebih dahulu.');

    const exportedAt = new Date();
    const tsAcademicYear = formatAcademicYear(period.ts.startYear);
    const loaded = await loadModelsForExport(db, { prodiId, period, scope: { kind: 'full' } });

    const storedWorkbook =
      period.status === 'locked' && loaded.snapshotExportFileId
        ? await readStoredSnapshotWorkbook(prodiId, loaded.snapshotExportFileId)
        : null;

    const buffer =
      storedWorkbook ??
      (await buildLkpsWorkbook({
        models: loaded.models,
        identitas: loaded.identitas,
        scope: 'full',
        evidenceMode: 'url',
        meta: {
          prodi: loaded.coverInfo.prodi,
          fakultas: loaded.coverInfo.fakultas,
          perguruanTinggi: loaded.coverInfo.perguruanTinggi,
          tsLabel: `TS ${tsAcademicYear}`,
          exportedAt,
          exportedBy: actor.name,
          orgChart: loaded.coverInfo.orgChart,
        },
      }));

    await logAppEvent(db, {
      action: 'export',
      actorUserId: actor.id,
      entityType: 'lkps_period',
      entityId: period.id,
      prodiId,
      meta: { scope: 'full' },
    });

    const filename = buildExportFilename({
      prodi: loaded.coverInfo.prodi,
      tsLabel: tsAcademicYear,
      scope: 'Lengkap',
      date: exportedAt,
      ext: 'xlsx',
    });

    return new Response(new Uint8Array(buffer), {
      headers: {
        'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        'Content-Length': String(buffer.byteLength),
        'Content-Disposition': attachmentDisposition(filename),
        'X-Content-Type-Options': 'nosniff',
        'Cache-Control': 'private, no-store',
      },
    });
  } catch (error) {
    return jsonErrorResponse(error);
  }
}
