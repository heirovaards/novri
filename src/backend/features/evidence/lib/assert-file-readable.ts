import { eq, getTableColumns } from 'drizzle-orm';
import type { PgColumn } from 'drizzle-orm/pg-core';
import { canPerform } from '@shared/permissions/can-perform';
import { entityTypes } from '@shared/constants/entity-types';
import type { EntityType } from '@shared/types/entity-type.type';
import type { SessionUser } from '@shared/types/session-user.type';
import { db } from '../../../db/client';
import { evidenceLinkTable } from '../../../db/tables/evidence-link.table';
import { DomainError } from '../../../shared/domain-error';
import { getEntityConfig } from '../../../lkps/workflow/get-entity-config';

export type ReadableFile = { id: string; prodiId: string; uploadedBy: string | null };

/**
 * Whether the caller owns any entry this file is linked to. Driven by `entityRegistry` rather
 * than a branch per entity type: an entity owned by the prodi has no personal owner and can
 * never be "mine", while a `dosen`-owned one matches on the row's owner.
 *
 * The link's `entityType` is plain text in the database, so an unknown value answers no instead
 * of throwing — a stale link must not break a download for an otherwise entitled reader.
 */
async function canReadLinkedEntity(user: SessionUser, entityType: string, entityId: string): Promise<boolean> {
  if (!user.dosenId) return false;
  if (!(entityTypes as readonly string[]).includes(entityType)) return false;

  const config = getEntityConfig(entityType as EntityType);
  if (config.ownerMode === 'prodi') return false;

  const columns = getTableColumns(config.table) as Record<string, PgColumn | undefined>;
  const idColumn = columns.id;
  const ownerDosenId = columns.ownerDosenId;
  const deletedAt = columns.deletedAt;
  if (!idColumn || !ownerDosenId || !deletedAt) return false;

  const [row] = await db.select({ ownerDosenId, deletedAt }).from(config.table).where(eq(idColumn, entityId)).limit(1);
  if (!row || row.deletedAt !== null) return false;

  return row.ownerDosenId === user.dosenId;
}

export async function assertFileReadable(user: SessionUser, file: ReadableFile, prodiId: string): Promise<void> {
  if (file.prodiId !== prodiId) throw new DomainError('FORBIDDEN', 'Anda tidak memiliki akses ke berkas ini.');

  if (canPerform(user, 'evidence.view_all')) return;
  if (file.uploadedBy === user.id) return;

  const links = await db.select({ entityType: evidenceLinkTable.entityType, entityId: evidenceLinkTable.entityId }).from(evidenceLinkTable).where(eq(evidenceLinkTable.fileId, file.id));

  for (const link of links) {
    if (await canReadLinkedEntity(user, link.entityType, link.entityId)) return;
  }

  throw new DomainError('FORBIDDEN', 'Anda tidak memiliki akses ke berkas ini.');
}
