import { formatAcademicYear } from '@shared/format/format-academic-year';
import { requireActorCapability } from '../../../auth/require-actor-capability';
import { db } from '../../../db/client';
import { getTableDefinition } from '../../../lkps/registry/get-table-definition';
import { parseTableCode } from '../../../lkps/registry/parse-table-code';
import { buildExportFilename } from '../../../lkps/render/build-export-filename';
import { buildLkpsWorkbook } from '../../../lkps/render/build-lkps-workbook';
import { DomainError } from '../../../shared/domain-error';
import { getCurrentProdiId } from '../../../shared/get-current-prodi-id';
import { jsonErrorResponse } from '../../../shared/json-error-response';
import { logAppEvent } from '../../audit/lib/log-app-event';
import { getActivePeriodQuery } from '../../period/queries/get-active-period.query';
import { loadModelsForExport } from '../lib/load-models-for-export';

function attachmentDisposition(filename: string): string {
  const ascii = filename.replace(/[^\x20-\x7e]/g, '_').replace(/["\\]/g, '_');
  return `attachment; filename="${ascii}"; filename*=UTF-8''${encodeURIComponent(filename)}`;
}

/** `GET /api/export/tabel/[code]` — exports a single official LKPS table as `.xlsx` (FR-13 AC1). */
export async function exportTableHandler(_request: Request, context: { params: Promise<{ code: string }> }): Promise<Response> {
  try {
    const actor = await requireActorCapability('export.run');
    const prodiId = await getCurrentProdiId();
    const { code } = await context.params;

    const parsed = parseTableCode(code);
    const definition = getTableDefinition(parsed.code);

    const period = await getActivePeriodQuery();
    if (!period) throw new DomainError('NO_ACTIVE_PERIOD', 'Belum ada periode LKPS. Kaprodi perlu membuat periode terlebih dahulu.');

    const exportedAt = new Date();
    const tsAcademicYear = formatAcademicYear(period.ts.startYear);
    const loaded = await loadModelsForExport(db, { prodiId, period, scope: { kind: 'table', code: definition.code } });
    const buffer = await buildLkpsWorkbook({
      models: loaded.models,
      scope: 'table',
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
    });

    await logAppEvent(db, {
      action: 'export',
      actorUserId: actor.id,
      entityType: 'lkps_period',
      entityId: period.id,
      prodiId,
      meta: { scope: 'table', code: definition.code },
    });

    const filename = buildExportFilename({
      prodi: loaded.coverInfo.prodi,
      tsLabel: tsAcademicYear,
      scope: `Tabel ${definition.code}`,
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
