import { and, eq } from 'drizzle-orm';
import { z } from 'zod';
import { requireActorCapability } from '../../../auth/require-actor-capability';
import { db } from '../../../db/client';
import { fileTable } from '../../../db/tables/file.table';
import { lkpsPeriodTable } from '../../../db/tables/lkps-period.table';
import { periodSnapshotTable } from '../../../db/tables/period-snapshot.table';
import { DomainError } from '../../../shared/domain-error';
import { getCurrentProdiId } from '../../../shared/get-current-prodi-id';
import { jsonErrorResponse } from '../../../shared/json-error-response';
import { getStorage } from '../../../storage/get-storage';

const uuidSchema = z.string().uuid();
const positiveIntPattern = /^[1-9]\d*$/;

function attachmentDisposition(filename: string): string {
  const ascii = filename.replace(/[^\x20-\x7e]/g, '_').replace(/["\\]/g, '_');
  return `attachment; filename="${ascii}"; filename*=UTF-8''${encodeURIComponent(filename)}`;
}

/**
 * `GET /api/periode/[periodId]/snapshot/[seq]` — streams the immutable `.xlsx` workbook stored
 * when snapshot `seq` of `periodId` was created (TRD §6, Phase 17 step 8). Gated on `period.view`.
 */
export async function downloadPeriodSnapshotHandler(
  _request: Request,
  context: { params: Promise<{ periodId: string; seq: string }> },
): Promise<Response> {
  try {
    await requireActorCapability('period.view');
    const prodiId = await getCurrentProdiId();
    const { periodId, seq: rawSeq } = await context.params;

    if (!uuidSchema.safeParse(periodId).success) {
      throw new DomainError('INVALID_INPUT', 'ID periode tidak valid.');
    }
    if (!positiveIntPattern.test(rawSeq)) {
      throw new DomainError('INVALID_INPUT', 'Nomor snapshot tidak valid.');
    }
    const seq = Number(rawSeq);

    const [row] = await db
      .select({
        storageKey: fileTable.storageKey,
        originalName: fileTable.originalName,
        mime: fileTable.mime,
      })
      .from(periodSnapshotTable)
      .innerJoin(lkpsPeriodTable, eq(lkpsPeriodTable.id, periodSnapshotTable.periodId))
      .innerJoin(fileTable, eq(fileTable.id, periodSnapshotTable.exportFileId))
      .where(
        and(
          eq(periodSnapshotTable.periodId, periodId),
          eq(lkpsPeriodTable.prodiId, prodiId),
          eq(periodSnapshotTable.seq, seq),
        ),
      )
      .limit(1);

    if (!row) throw new DomainError('NOT_FOUND', 'Snapshot periode tidak ditemukan.');

    const bytes = await getStorage().get(row.storageKey);

    return new Response(new Uint8Array(bytes), {
      headers: {
        'Content-Type': row.mime,
        'Content-Length': String(bytes.byteLength),
        'Content-Disposition': attachmentDisposition(row.originalName),
        'X-Content-Type-Options': 'nosniff',
        'Cache-Control': 'private, no-store',
      },
    });
  } catch (error) {
    return jsonErrorResponse(error);
  }
}
