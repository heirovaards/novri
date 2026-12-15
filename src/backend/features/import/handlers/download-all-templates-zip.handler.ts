import { PassThrough, Readable } from 'node:stream';
import { ZipArchive } from 'archiver';
import { NextResponse } from 'next/server';
import { tableImportCatalog } from '@shared/constants/table-import-catalog';
import { requireActorCapability } from '../../../auth/require-actor-capability';
import { getCurrentProdiId } from '../../../shared/get-current-prodi-id';
import { jsonErrorResponse } from '../../../shared/json-error-response';
import { buildTableImportTemplate } from '../lib/build-table-import-template';
import { loadTableImportContext } from '../lib/load-table-import-context';
import { tableImportRegistry } from '../lib/table-import-registry';

export async function downloadAllTemplatesZipHandler(): Promise<Response> {
  try {
    await requireActorCapability('import.run');
    const prodiId = await getCurrentProdiId();
    const ctx = await loadTableImportContext(prodiId);

    const passThrough = new PassThrough();
    const archive = new ZipArchive({ zlib: { level: 6 } });

    archive.on('error', (error) => {
      passThrough.destroy(error);
    });
    archive.pipe(passThrough);

    void (async () => {
      try {
        for (const item of tableImportCatalog) {
          const spec = tableImportRegistry.get(item.key);
          if (!spec) continue;
          const buffer = await buildTableImportTemplate(spec, ctx);
          archive.append(buffer, { name: `${item.zipFolder}/${item.filename}` });
        }
        await archive.finalize();
      } catch (error) {
        passThrough.destroy(error instanceof Error ? error : new Error(String(error)));
      }
    })();

    const stream = Readable.toWeb(passThrough) as ReadableStream<Uint8Array>;
    return new NextResponse(stream as unknown as BodyInit, {
      headers: {
        'Content-Type': 'application/zip',
        'Content-Disposition': 'attachment; filename="Semua Templat Impor LKPS.zip"',
      },
    });
  } catch (error) {
    return jsonErrorResponse(error);
  }
}
