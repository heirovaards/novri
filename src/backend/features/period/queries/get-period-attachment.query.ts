import { and, eq } from 'drizzle-orm';
import type { PeriodAttachmentKind } from '@shared/constants/period-attachment-kinds';
import type { FileRef } from '@shared/types/file-ref.type';
import { requireSessionUser } from '../../../auth/require-session-user';
import { db } from '../../../db/client';
import { getCurrentProdiId } from '../../../shared/get-current-prodi-id';
import { fileTable } from '../../../db/tables/file.table';
import { periodAttachmentTable } from '../../../db/tables/period-attachment.table';
import { findOpenPeriod } from '../lib/find-open-period';

/** The file attached to the active period for one kind, or null. Read-only, so a locked period is fine. */
export async function getPeriodAttachmentQuery(kind: PeriodAttachmentKind): Promise<FileRef | null> {
  await requireSessionUser();
  const prodiId = await getCurrentProdiId();

  const period = await findOpenPeriod(db, prodiId);
  if (!period) return null;

  const [row] = await db
    .select({ id: fileTable.id, name: fileTable.originalName, size: fileTable.sizeBytes, mime: fileTable.mime })
    .from(periodAttachmentTable)
    .innerJoin(fileTable, eq(fileTable.id, periodAttachmentTable.fileId))
    .where(and(eq(periodAttachmentTable.periodId, period.id), eq(periodAttachmentTable.kind, kind)))
    .limit(1);

  return row ?? null;
}
