import { NextResponse } from 'next/server';
import { requireActorCapability } from '../../../auth/require-actor-capability';
import { DomainError } from '../../../shared/domain-error';
import { getCurrentProdiId } from '../../../shared/get-current-prodi-id';
import { jsonErrorResponse } from '../../../shared/json-error-response';
import { buildTableImportTemplate } from '../lib/build-table-import-template';
import { loadTableImportContext } from '../lib/load-table-import-context';
import { tableImportRegistry } from '../lib/table-import-registry';

export async function downloadTableTemplateHandler(_request: Request, context: { params: Promise<{ key: string }> }): Promise<Response> {
  try {
    await requireActorCapability('import.run');
    const { key } = await context.params;
    const spec = tableImportRegistry.get(key);
    if (!spec) throw new DomainError('NOT_FOUND', `Templat impor untuk tabel "${key}" tidak ditemukan.`);

    const prodiId = await getCurrentProdiId();
    const ctx = await loadTableImportContext(prodiId);
    const buffer = await buildTableImportTemplate(spec, ctx);

    return new NextResponse(buffer as unknown as BodyInit, {
      headers: {
        'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        'Content-Disposition': `attachment; filename="${spec.filename}"`,
      },
    });
  } catch (error) {
    return jsonErrorResponse(error);
  }
}
