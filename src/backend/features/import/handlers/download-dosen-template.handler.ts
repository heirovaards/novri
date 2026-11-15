import { NextResponse } from 'next/server';
import { requireActorCapability } from '../../../auth/require-actor-capability';
import { jsonErrorResponse } from '../../../shared/json-error-response';
import { buildDosenImportTemplate } from '../lib/build-dosen-import-template';
import { listRefOptionsForFormQuery } from '../../master/queries/list-ref-options-for-form.query';

export async function downloadDosenTemplateHandler(): Promise<Response> {
  try {
    await requireActorCapability('import.run');
    const jabatanStruktural = await listRefOptionsForFormQuery('jabatan_struktural');
    const buffer = await buildDosenImportTemplate(jabatanStruktural.map((option) => option.label));

    return new NextResponse(buffer as unknown as BodyInit, {
      headers: {
        'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        'Content-Disposition': 'attachment; filename="Templat Impor Dosen.xlsx"',
      },
    });
  } catch (error) {
    return jsonErrorResponse(error);
  }
}
