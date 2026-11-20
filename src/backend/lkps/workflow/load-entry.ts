import { and, eq, getTableColumns, getTableName } from 'drizzle-orm';
import type { PgColumn } from 'drizzle-orm/pg-core';
import type { EntityType } from '@shared/types/entity-type.type';
import { DomainError } from '../../shared/domain-error';
import type { db } from '../../db/client';
import { getEntityConfig } from './get-entity-config';

type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];

export type LoadedEntry = {
  row: Record<string, unknown>;
  /** Child rows keyed by their table's database name — `dana_tahun`, `tridharma_dana`, … */
  children: Record<string, Record<string, unknown>[]>;
};

/**
 * One entry with its children, scoped to the prodi and excluding soft-deleted rows — every
 * caller wants both filters, so neither is optional and none of them repeats them.
 *
 * Returns `null` when the row does not exist, belongs to another prodi, or has been deleted:
 * all three are "not found" to the caller, which must not be able to tell them apart.
 */
export async function loadEntry(tx: typeof db | Tx, args: { entityType: EntityType; id: string; prodiId: string }): Promise<LoadedEntry | null> {
  const config = getEntityConfig(args.entityType);
  const columns = getTableColumns(config.table) as Record<string, PgColumn | undefined>;

  const idColumn = columns.id;
  const prodiId = columns.prodiId;
  const deletedAt = columns.deletedAt;
  if (!idColumn || !prodiId || !deletedAt) throw new DomainError('UNEXPECTED', `Tabel entitas ${args.entityType} tidak memakai workflowColumns().`);

  const [row] = await tx
    .select()
    .from(config.table)
    .where(and(eq(idColumn, args.id), eq(prodiId, args.prodiId)))
    .limit(1);

  const entry = row as Record<string, unknown> | undefined;
  if (!entry || entry.deletedAt !== null) return null;

  const children: LoadedEntry['children'] = {};
  for (const child of config.childTables ?? []) {
    const childColumns = getTableColumns(child.table) as Record<string, PgColumn | undefined>;
    const fk = Object.values(childColumns).find((column) => column?.name === child.fk);
    if (!fk) throw new DomainError('UNEXPECTED', `Tabel anak ${getTableName(child.table)} tidak punya kolom ${child.fk}.`);

    const rows = await tx.select().from(child.table).where(eq(fk, args.id));
    children[getTableName(child.table)] = rows as Record<string, unknown>[];
  }

  return { row: entry, children };
}
