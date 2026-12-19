import { NextResponse } from 'next/server';
import type { ImportPreview } from '@shared/types/import-preview.type';
import { assertSameOrigin } from '../../../auth/assert-same-origin';
import { requireActorCapability } from '../../../auth/require-actor-capability';
import { db } from '../../../db/client';
import { DomainError } from '../../../shared/domain-error';
import { getCurrentProdiId } from '../../../shared/get-current-prodi-id';
import { jsonErrorResponse } from '../../../shared/json-error-response';
import { assertPeriodOpen } from '../../period/lib/assert-period-open';
import { loadTableImportContext } from '../lib/load-table-import-context';
import { readImportWorkbook } from '../lib/read-import-workbook';
import { saveImportJob } from '../lib/save-import-job';
import { tableImportRegistry } from '../lib/table-import-registry';

export async function previewTableImportHandler(request: Request, context: { params: Promise<{ key: string }> }): Promise<Response> {
  try {
    assertSameOrigin(request);
    const actor = await requireActorCapability('import.run');
    const { key } = await context.params;
    const spec = tableImportRegistry.get(key);
    if (!spec) throw new DomainError('NOT_FOUND', `Impor untuk tabel "${key}" tidak ditemukan.`);

    const prodiId = await getCurrentProdiId();
    const period = spec.requiresOpenPeriod ? await assertPeriodOpen(db, prodiId) : undefined;

    const formData = await request.formData();
    const file = formData.get('file');
    if (!(file instanceof Blob)) throw new DomainError('INVALID_INPUT', 'Berkas tidak ditemukan.');
    const buffer = Buffer.from(await file.arrayBuffer());

    const { headers, rows: rawRows } = await readImportWorkbook(buffer);

    const headerSet = new Set(headers);
    const missingRequired = spec.columns.filter((col) => col.required && !headerSet.has(col.header)).map((col) => col.header);
    if (missingRequired.length > 0) {
      throw new DomainError('INVALID_INPUT', `Kolom wajib tidak ditemukan pada berkas: ${missingRequired.join(', ')}. Pastikan Anda memakai templat yang sesuai.`);
    }

    const ctx = await loadTableImportContext(prodiId, period !== undefined ? { period } : undefined);
    const state = spec.prepareValidation ? await spec.prepareValidation(db, ctx) : {};

    const results = rawRows.map((raw, index) => spec.validateRow(raw, index + 2, ctx, state));
    const jobRows = rawRows.map((raw, index) => ({ row: index + 2, raw, result: results[index]! }));

    const { id: jobId } = await saveImportJob({
      prodiId,
      createdBy: actor.id,
      entity: spec.key,
      headers,
      rows: jobRows,
    });

    const preview: ImportPreview = {
      jobId,
      totalRows: results.length,
      validCount: results.filter((row) => row.outcome === 'valid').length,
      errorCount: results.filter((row) => row.outcome === 'error').length,
      duplicateCount: results.filter((row) => row.outcome === 'duplicate').length,
      problemRows: results.filter((row) => row.outcome !== 'valid').slice(0, 200),
    };

    return NextResponse.json(preview);
  } catch (error) {
    return jsonErrorResponse(error);
  }
}
