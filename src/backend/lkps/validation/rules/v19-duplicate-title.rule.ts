import { and, eq, getTableColumns, isNull, ne, sql } from 'drizzle-orm';
import type { PgColumn } from 'drizzle-orm/pg-core';
import { dosenTable } from '../../../db/tables/dosen.table';
import { getEntityConfig } from '../../workflow/get-entity-config';
import type { Rule } from '../rule.type';

type TitledRow = { id?: string; judul?: string | null; ownerDosenId?: string | null; kind?: string };

/**
 * V-19 (PRD §10): another live row of the *same official table* — same entity, same `kind` for
 * `tridharma`/`hki` since those two split one entity into two tables by it — shares this row's
 * Judul (case- and space-insensitive) and its Ketua/DTPR (`ownerDosenId`, the one column every
 * `ownerMode: 'dosen'` entity carries, rather than a per-entity field name). Generic over the
 * three entities it covers (`appliesTo`), the same "one rule, data instead of branches" shape
 * `ruleV22UniqueWithinTable` already uses — `kerjasama` is deliberately absent (PRD §10: "Judul
 * Kerjasama" has no duplicate-title rule).
 */
export const ruleV19DuplicateTitle: Rule = {
  id: 'V-19',
  severity: 'warning',
  appliesTo: ['tridharma', 'publikasi', 'hki'],
  check: async (ctx) => {
    const row = ctx.row as TitledRow;
    const judul = (row.judul ?? '').trim();
    if (!judul) return null;

    const config = getEntityConfig(ctx.entityType);
    const columns = getTableColumns(config.table) as Record<string, PgColumn>;

    const conditions = [
      eq(columns.prodiId!, ctx.prodiId),
      isNull(columns.deletedAt!),
      sql`lower(regexp_replace(${columns.judul}, '\\s+', ' ', 'g')) = lower(regexp_replace(${judul}, '\\s+', ' ', 'g'))`,
    ];
    if (row.ownerDosenId) conditions.push(eq(columns.ownerDosenId!, row.ownerDosenId));
    else conditions.push(isNull(columns.ownerDosenId!));
    if (row.kind !== undefined && columns.kind) conditions.push(eq(columns.kind, row.kind));
    if (row.id) conditions.push(ne(columns.id!, row.id));

    const [duplicate] = await ctx.tx
      .select({ id: columns.id! })
      .from(config.table)
      .where(and(...conditions))
      .limit(1);
    if (!duplicate) return null;

    const [owner] = row.ownerDosenId ? await ctx.tx.select({ nama: dosenTable.nama }).from(dosenTable).where(eq(dosenTable.id, row.ownerDosenId)).limit(1) : [];

    return { ruleId: 'V-19', severity: 'warning' as const, field: 'judul', message: `Judul yang sama sudah tercatat atas nama ${owner?.nama ?? '—'}.` };
  },
};
