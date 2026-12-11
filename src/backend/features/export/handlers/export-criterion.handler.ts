import { formatAcademicYear } from '@shared/format/format-academic-year';
import { requireActorCapability } from '../../../auth/require-actor-capability';
import { db } from '../../../db/client';
import { buildExportFilename } from '../../../lkps/render/build-export-filename';
import { buildLkpsWorkbook } from '../../../lkps/render/build-lkps-workbook';
import { DomainError } from '../../../shared/domain-error';
import { getCurrentProdiId } from '../../../shared/get-current-prodi-id';
import { jsonErrorResponse } from '../../../shared/json-error-response';
import { logAppEvent } from '../../audit/lib/log-app-event';
import { getActivePeriodQuery } from '../../period/queries/get-active-period.query';
import { loadModelsForExport } from '../lib/load-models-for-export';

type CriterionNum = 1 | 2 | 3 | 4 | 5 | 6;

function parseCriterion(raw: string): CriterionNum {
  if (!/^[1-6]$/.test(raw.trim())) {
    throw new DomainError('INVALID_INPUT', `Nomor kriteria tidak valid: ${raw}`);
  }
  return Number(raw.trim()) as CriterionNum;
}

function attachmentDisposition(filename: string): string {
  const ascii = filename.replace(/[^\x20-\x7e]/g, '_').replace(/["\\]/g, '_');
  return `attachment; filename="${ascii}"; filename*=UTF-8''${encodeURIComponent(filename)}`;
}

/** `GET /api/export/kriteria/[criterion]` — exports one criterion's tables as `.xlsx` (FR-13 AC1). */
export async function exportCriterionHandler(_request: Request, context: { params: Promise<{ criterion: string }> }): Promise<Response> {
  try {
    const actor = await requireActorCapability('export.run');
    const prodiId = await getCurrentProdiId();
    const { criterion: rawCriterion } = await context.params;
    const criterion = parseCriterion(rawCriterion);

    const period = await getActivePeriodQuery();
    if (!period) throw new DomainError('NO_ACTIVE_PERIOD', 'Belum ada periode LKPS. Kaprodi perlu membuat periode terlebih dahulu.');

    const exportedAt = new Date();
    const tsAcademicYear = formatAcademicYear(period.ts.startYear);
    const loaded = await loadModelsForExport(db, { prodiId, period, scope: { kind: 'criterion', criterion } });
    const buffer = await buildLkpsWorkbook({
      models: loaded.models,
      scope: 'criterion',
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
      meta: { scope: 'criterion', code: String(criterion) },
    });

    const filename = buildExportFilename({
      prodi: loaded.coverInfo.prodi,
      tsLabel: tsAcademicYear,
      scope: `Kriteria ${criterion}`,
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
