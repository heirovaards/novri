import { NextResponse } from 'next/server';
import { requireActorCapability } from '../../../auth/require-actor-capability';
import { jsonErrorResponse } from '../../../shared/json-error-response';
import { buildMahasiswaImportTemplate } from '../lib/build-mahasiswa-import-template';

export async function downloadMahasiswaTemplateHandler(): Promise<Response> {
  try {
    await requireActorCapability('import.run');
    const buffer = await buildMahasiswaImportTemplate();

    return new NextResponse(buffer as unknown as BodyInit, {
      headers: {
        'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        'Content-Disposition': 'attachment; filename="Templat Impor Mahasiswa.xlsx"',
      },
    });
  } catch (error) {
    return jsonErrorResponse(error);
  }
}
