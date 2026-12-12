import { eq } from 'drizzle-orm';
import { NextResponse } from 'next/server';
import type { ImportPreview } from '@shared/types/import-preview.type';
import { requireActorCapability } from '../../../auth/require-actor-capability';
import { assertSameOrigin } from '../../../auth/assert-same-origin';
import { jsonErrorResponse } from '../../../shared/json-error-response';
import { DomainError } from '../../../shared/domain-error';
import { getCurrentProdiId } from '../../../shared/get-current-prodi-id';
import { db } from '../../../db/client';
import { mahasiswaTable } from '../../../db/tables/mahasiswa.table';
import { listAcademicYearsQuery } from '../../period/queries/list-academic-years.query';
import { readImportWorkbook } from '../lib/read-import-workbook';
import { validateMahasiswaImportRow } from '../lib/validate-mahasiswa-import-row';
import { saveImportJob } from '../lib/save-import-job';

export async function previewMahasiswaImportHandler(request: Request): Promise<Response> {
  try {
    assertSameOrigin(request);
    const actor = await requireActorCapability('import.run');
    const prodiId = await getCurrentProdiId();

    const formData = await request.formData();
    const file = formData.get('file');
    if (!(file instanceof Blob)) throw new DomainError('INVALID_INPUT', 'Berkas tidak ditemukan.');
    const buffer = Buffer.from(await file.arrayBuffer());

    const { headers, rows: rawRows } = await readImportWorkbook(buffer);

    const existingMahasiswa = await db.select({ nim: mahasiswaTable.nim }).from(mahasiswaTable).where(eq(mahasiswaTable.prodiId, prodiId));
    const existingNims = new Set(existingMahasiswa.map((row) => row.nim));
    const seenNims = new Set<string>();
    const academicYears = await listAcademicYearsQuery();
    const academicYearByStartYear = new Map(academicYears.map((year) => [year.startYear, year.id]));

    const results = rawRows.map((raw, index) => validateMahasiswaImportRow(raw, index + 2, { existingNims, seenNims, academicYearByStartYear }));

    const jobRows = rawRows.map((raw, index) => ({ row: index + 2, raw, result: results[index]! }));
    const { id: jobId } = await saveImportJob({ prodiId, createdBy: actor.id, entity: 'mahasiswa', headers, rows: jobRows });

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
