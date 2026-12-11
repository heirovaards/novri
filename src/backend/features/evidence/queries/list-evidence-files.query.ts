import { and, desc, eq, notExists, sql } from 'drizzle-orm';
import { canPerform } from '@shared/permissions/can-perform';
import { requireSessionUser } from '../../../auth/require-session-user';
import { DomainError } from '../../../shared/domain-error';
import { getCurrentProdiId } from '../../../shared/get-current-prodi-id';
import { db } from '../../../db/client';
import { user } from '../../../db/auth-schema';
import { evidenceLinkTable } from '../../../db/tables/evidence-link.table';
import { periodAttachmentTable } from '../../../db/tables/period-attachment.table';
import { periodSnapshotTable } from '../../../db/tables/period-snapshot.table';
import { fileTable } from '../../../db/tables/file.table';

export type EvidenceFileRow = {
  id: string;
  name: string;
  mime: string;
  size: number;
  uploadedBy: string | null;
  uploadedByName: string | null;
  createdAt: Date;
  linkCount: number;
  canDelete: boolean;
};

export async function listEvidenceFilesQuery(filters: { unlinkedOnly?: boolean } = {}): Promise<EvidenceFileRow[]> {
  const actor = await requireSessionUser();
  const prodiId = await getCurrentProdiId();

  const seesEveryFile = canPerform(actor, 'evidence.view_all');
  if (!seesEveryFile && !canPerform(actor, 'evidence.view_own')) {
    throw new DomainError('FORBIDDEN', 'Anda tidak memiliki akses ke pustaka bukti.');
  }

  // A file counts as linked when any entry links it or any period attaches it (FR-10.9).
  const linkCount = sql<number>`(
    (select count(*) from ${evidenceLinkTable} where ${evidenceLinkTable.fileId} = ${fileTable.id})
    + (select count(*) from ${periodAttachmentTable} where ${periodAttachmentTable.fileId} = ${fileTable.id})
  )::int`;

  // Snapshot workbooks live in `file` for storage/FK integrity, not as user evidence in `/bukti`.
  const notSnapshotExport = notExists(
    db.select({ id: periodSnapshotTable.id }).from(periodSnapshotTable).where(eq(periodSnapshotTable.exportFileId, fileTable.id)),
  );

  const scope = [eq(fileTable.prodiId, prodiId), notSnapshotExport];
  if (!seesEveryFile) scope.push(eq(fileTable.uploadedBy, actor.id));
  if (filters.unlinkedOnly) scope.push(sql`${linkCount} = 0`);

  const rows = await db
    .select({
      id: fileTable.id,
      name: fileTable.originalName,
      mime: fileTable.mime,
      size: fileTable.sizeBytes,
      uploadedBy: fileTable.uploadedBy,
      uploadedByName: user.name,
      createdAt: fileTable.createdAt,
      linkCount,
    })
    .from(fileTable)
    .leftJoin(user, eq(user.id, fileTable.uploadedBy))
    .where(and(...scope))
    .orderBy(desc(fileTable.createdAt));

  const mayDeleteAnyUnlinked = canPerform(actor, 'evidence.view_all');

  return rows.map((row) => ({
    ...row,
    canDelete: row.linkCount === 0 && (mayDeleteAnyUnlinked || row.uploadedBy === actor.id),
  }));
}
