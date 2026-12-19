import { NextResponse } from 'next/server';
import type { UploadedFile } from '@shared/types/file-ref.type';
import { requireActorCapability } from '../../../auth/require-actor-capability';
import { assertSameOrigin } from '../../../auth/assert-same-origin';
import { jsonErrorResponse } from '../../../shared/json-error-response';
import { DomainError } from '../../../shared/domain-error';
import { getCurrentProdiId } from '../../../shared/get-current-prodi-id';
import { withActor } from '../../../shared/with-actor';
import { fileTable } from '../../../db/tables/file.table';
import { getStorage } from '../../../storage/get-storage';
import { ruleV21FileTypeAndSize } from '../../../lkps/validation/rules/v21-file-type-and-size.rule';
import { detectFileType } from '../lib/detect-file-type';
import { hashFileSha256 } from '../lib/hash-file-sha256';
import { buildStorageKey } from '../lib/build-storage-key';
import { findFileByHash } from '../lib/find-file-by-hash';
import { getMaxUploadBytes } from '../lib/get-max-upload-bytes';

const STATUS_BY_REASON = { size: 413, type: 415 } as const;

/**
 * Content-Length covers the whole multipart body, not just the file, so the early guard allows
 * room for boundaries and part headers. It only catches grossly oversized bodies before they
 * are buffered; the authoritative size check runs on the decoded file (TRD §16.2).
 */
const MULTIPART_OVERHEAD_BYTES = 64 * 1024;

/**
 * The client picks the name, so strip anything that could escape a path or a header.
 * `\p{Cc}` is the Unicode control category — written as a property escape rather than a literal
 * range so no control character ever appears in this source file.
 */
function safeOriginalName(name: string): string {
  const base = name.split(/[/\\]/).pop() ?? 'berkas';
  const cleaned = base.replace(/\p{Cc}/gu, '').trim();
  return (cleaned === '' ? 'berkas' : cleaned).slice(0, 200);
}

/**
 * Deliberately does not call `assertPeriodOpen`. The library is not period-scoped (`file` has no
 * period column): PRD FR-15.4 exempts non-LKPS data from the lock and FR-03.5 keeps such data
 * usable with no period at all. A file only becomes LKPS data once an entry links it, and that
 * write is period-gated in `saveEntry`. Two tests pin this — do not "fix" it.
 */
export async function uploadFileHandler(request: Request): Promise<Response> {
  try {
    assertSameOrigin(request);
    const actor = await requireActorCapability('evidence.view_all');
    const prodiId = await getCurrentProdiId();
    const maxBytes = getMaxUploadBytes();

    const declaredLength = Number(request.headers.get('content-length'));
    if (Number.isFinite(declaredLength) && declaredLength > maxBytes + MULTIPART_OVERHEAD_BYTES) {
      return NextResponse.json({ code: 'INVALID_INPUT', message: `Ukuran file melebihi ${Math.floor(maxBytes / (1024 * 1024))} MB.` }, { status: 413 });
    }

    const formData = await request.formData();
    const uploaded = formData.get('file');
    if (!(uploaded instanceof File)) throw new DomainError('INVALID_INPUT', 'Berkas tidak ditemukan.');

    const buffer = Buffer.from(await uploaded.arrayBuffer());
    const detected = await detectFileType(buffer);

    const violation = ruleV21FileTypeAndSize({ mime: detected?.mime ?? null, sizeBytes: buffer.byteLength, maxSizeBytes: maxBytes });
    if (violation) {
      return NextResponse.json({ code: 'INVALID_INPUT', message: violation.violation.message }, { status: STATUS_BY_REASON[violation.reason] });
    }
    // V-21 passed, so the content really is one of the three accepted types.
    const { ext, mime } = detected!;

    const sha256 = hashFileSha256(buffer);
    const existing = await findFileByHash(prodiId, sha256);
    if (existing) {
      const body: UploadedFile = { id: existing.id, name: existing.originalName, size: existing.sizeBytes, mime: existing.mime, reused: true };
      return NextResponse.json(body);
    }

    const originalName = safeOriginalName(uploaded.name);
    const storage = getStorage();
    const storageKey = buildStorageKey({ prodiId, ext });
    await storage.put(storageKey, buffer, mime);

    const [inserted] = await withActor(actor.id, async (tx) =>
      tx
        .insert(fileTable)
        .values({ prodiId, storageKey, originalName, mime, sizeBytes: buffer.byteLength, sha256, uploadedBy: actor.id })
        .onConflictDoNothing({ target: [fileTable.prodiId, fileTable.sha256] })
        .returning({ id: fileTable.id }),
    );

    // Concurrent uploads of identical bytes: the unique index took the other one, so drop the
    // blob this request wrote and answer with the row that won.
    if (!inserted) {
      await storage.delete(storageKey);
      const winner = await findFileByHash(prodiId, sha256);
      if (!winner) throw new DomainError('UNEXPECTED', 'Gagal menyimpan berkas.');
      const body: UploadedFile = { id: winner.id, name: winner.originalName, size: winner.sizeBytes, mime: winner.mime, reused: true };
      return NextResponse.json(body);
    }

    const body: UploadedFile = { id: inserted.id, name: originalName, size: buffer.byteLength, mime, reused: false };
    return NextResponse.json(body, { status: 201 });
  } catch (error) {
    return jsonErrorResponse(error);
  }
}
