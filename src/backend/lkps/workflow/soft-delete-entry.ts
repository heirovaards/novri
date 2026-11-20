import { and, eq, getTableColumns } from 'drizzle-orm';
import type { PgColumn } from 'drizzle-orm/pg-core';
import type { EntityType } from '@shared/types/entity-type.type';
import { evidenceLinkTable } from '../../db/tables/evidence-link.table';
import { DomainError } from '../../shared/domain-error';
import type { db } from '../../db/client';
import { getEntityConfig } from './get-entity-config';

type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];

/**
 * PRD §7.2 rule 3: deleting an entry stamps `deleted_at` and nothing more. The row stays for the
 * audit trail, and its children stay with it — every read path filters on the parent, so they
 * disappear from lists, previews and exports without being touched.
 *
 * Its evidence links are removed, which only unlinks: the files stay in the library and become
 * deletable there once nothing else references them (TRD §13.4, FR-10.10).
 */
export async function softDeleteEntry(tx: Tx, args: { entityType: EntityType; id: string; prodiId: string }): Promise<void> {
  const config = getEntityConfig(args.entityType);
  const columns = getTableColumns(config.table) as Record<string, PgColumn | undefined>;

  const idColumn = columns.id;
  const prodiId = columns.prodiId;
  const deletedAt = columns.deletedAt;
  if (!idColumn || !prodiId || !deletedAt) throw new DomainError('UNEXPECTED', `Tabel entitas ${args.entityType} tidak memakai workflowColumns().`);

  await tx
    .update(config.table)
    .set({ deletedAt: new Date() })
    .where(and(eq(idColumn, args.id), eq(prodiId, args.prodiId)));

  await tx.delete(evidenceLinkTable).where(and(eq(evidenceLinkTable.entityType, args.entityType), eq(evidenceLinkTable.entityId, args.id)));
}
