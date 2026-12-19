import { eq } from 'drizzle-orm';
import { NextResponse } from 'next/server';
import type { ImportPreview } from '@shared/types/import-preview.type';
import { requireActorCapability } from '../../../auth/require-actor-capability';
import { assertSameOrigin } from '../../../auth/assert-same-origin';
import { jsonErrorResponse } from '../../../shared/json-error-response';
import { DomainError } from '../../../shared/domain-error';
import { getCurrentProdiId } from '../../../shared/get-current-prodi-id';
import { db } from '../../../db/client';
import { dosenTable } from '../../../db/tables/dosen.table';
import { listRefOptionsForFormQuery } from '../../master/queries/list-ref-options-for-form.query';
import { readImportWorkbook } from '../lib/read-import-workbook';
import { validateDosenImportRow } from '../lib/validate-dosen-import-row';
import { saveImportJob } from '../lib/save-import-job';

export async function previewDosenImportHandler(request: Request): Promise<Response> {
  try {
    assertSameOrigin(request);
    const actor = await requireActorCapability('import.run');
    const prodiId = await getCurrentProdiId();

    const formData = await request.formData();
    const file = formData.get('file');
    if (!(file instanceof Blob)) throw new DomainError('INVALID_INPUT', 'Berkas tidak ditemukan.');
    const buffer = Buffer.from(await file.arrayBuffer());

    const { headers, rows: rawRows } = await readImportWorkbook(buffer);

    const existingDosen = await db.select({ nidn: dosenTable.nidn }).from(dosenTable).where(eq(dosenTable.prodiId, prodiId));
    const existingNidns = new Set(existingDosen.map((row) => row.nidn));
    const seenNidns = new Set<string>();
    const jabatanStrukturalOptions = await listRefOptionsForFormQuery('jabatan_struktural');
    const jabatanStrukturalByLabel = new Map(jabatanStrukturalOptions.map((option) => [option.label.toLowerCase(), option.id]));

    const results = rawRows.map((raw, index) => validateDosenImportRow(raw, index + 2, { existingNidns, seenNidns, jabatanStrukturalByLabel }));

    const jobRows = rawRows.map((raw, index) => ({ row: index + 2, raw, result: results[index]! }));
    const { id: jobId } = await saveImportJob({ prodiId, createdBy: actor.id, entity: 'dosen', headers, rows: jobRows });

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
