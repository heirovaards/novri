import { NextResponse } from 'next/server';
import { requireActorCapability } from '../../../auth/require-actor-capability';
import { jsonErrorResponse } from '../../../shared/json-error-response';
import { getCurrentProdiId } from '../../../shared/get-current-prodi-id';
import { loadImportJob } from '../lib/load-import-job';
import { buildImportErrorReport } from '../lib/build-import-error-report';

export async function downloadImportErrorReportHandler(_request: Request, context: { params: Promise<{ jobId: string }> }): Promise<Response> {
  try {
    const actor = await requireActorCapability('import.run');
    const prodiId = await getCurrentProdiId();
    const { jobId } = await context.params;

    const job = await loadImportJob(jobId, { prodiId, createdBy: actor.id });
    const buffer = await buildImportErrorReport(job.headers, job.rows);

    return new NextResponse(buffer as unknown as BodyInit, {
      headers: {
        'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        'Content-Disposition': 'attachment; filename="Laporan Galat Impor.xlsx"',
      },
    });
  } catch (error) {
    return jsonErrorResponse(error);
  }
}
