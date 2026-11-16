import { eq } from 'drizzle-orm';
import { requireActor } from '../../../auth/require-actor';
import { jsonErrorResponse } from '../../../shared/json-error-response';
import { DomainError } from '../../../shared/domain-error';
import { getCurrentProdiId } from '../../../shared/get-current-prodi-id';
import { db } from '../../../db/client';
import { fileTable } from '../../../db/tables/file.table';
import { getStorage } from '../../../storage/get-storage';
import { assertFileReadable } from '../lib/assert-file-readable';

/** RFC 6266: a quoted ASCII fallback plus the real UTF-8 name for clients that understand it. */
function contentDisposition(originalName: string): string {
  const ascii = originalName.replace(/[^\x20-\x7e]/g, '_').replace(/["\\]/g, '_');
  return `inline; filename="${ascii}"; filename*=UTF-8''${encodeURIComponent(originalName)}`;
}

export async function downloadFileHandler(_request: Request, context: { params: Promise<{ fileId: string }> }): Promise<Response> {
  try {
    const actor = await requireActor();
    const prodiId = await getCurrentProdiId();
    const { fileId } = await context.params;

    const [file] = await db.select().from(fileTable).where(eq(fileTable.id, fileId)).limit(1);
    if (!file) throw new DomainError('NOT_FOUND', 'Berkas tidak ditemukan.');

    await assertFileReadable(actor, file, prodiId);

    const bytes = await getStorage().get(file.storageKey);

    return new Response(new Uint8Array(bytes), {
      headers: {
        'Content-Type': file.mime,
        'Content-Length': String(bytes.byteLength),
        'Content-Disposition': contentDisposition(file.originalName),
        'X-Content-Type-Options': 'nosniff',
        'Cache-Control': 'private, no-store',
      },
    });
  } catch (error) {
    return jsonErrorResponse(error);
  }
}
