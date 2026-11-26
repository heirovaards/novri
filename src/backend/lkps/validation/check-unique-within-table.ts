import { and, getTableColumns, isNull, ne, sql } from 'drizzle-orm';
import type { EntityType } from '@shared/types/entity-type.type';
import type { RuleViolation } from '@shared/types/action-result.type';
import { getEntityConfig } from '../workflow/get-entity-config';
import type { Rule } from './rule.type';
import { uniqueKeys } from './unique-keys';

type Tx = Parameters<Rule['check']>[0]['tx'];

/**
 * V-22's own check (PRD §10): no other live entry of this table shares the entry's key. Split
 * into its own file so `saveEntry` can call it pre-write — `runEntryRules` only runs after the
 * row is already written, so a key the partial unique index protects would otherwise die as a
 * raw Postgres error (on a draft as much as a submit, since the index does not know about
 * intent) before `ruleV22UniqueWithinTable` ever got a turn to produce this Indonesian message.
 * `check-single-export` allows one runtime export per file, which is why this lives apart from
 * the rule itself (`v22-unique-within-table.rule.ts`) and from `uniqueKeys` (`unique-keys.ts`).
 *
 * `entityType` and `row` here are the same shapes `RuleCtx` carries; `tx`/`prodiId` are passed
 * separately so this is callable before a `RuleCtx` exists.
 */
export async function checkUniqueWithinTable(tx: Tx, prodiId: string, entityType: EntityType, row: Record<string, unknown>): Promise<RuleViolation | null> {
  const specFor = uniqueKeys[entityType];
  if (!specFor) return null;

  const key = specFor(row);
  const table = getEntityConfig(entityType).table;
  const columns = getTableColumns(table) as Record<string, unknown>;

  const conditions = [sql`${columns.prodiId} = ${prodiId}`, isNull(columns.deletedAt as Parameters<typeof isNull>[0])];
  for (const field of key.fields) {
    const column = columns[field.key];
    if (!column) return null;
    const value = row[field.key];
    const isEmpty = value === null || value === undefined || value === '';

    // Postgres treats NULLs as distinct in a unique index, so an empty key is not a duplicate
    // unless the index coalesces it — the one place a blank still has to be reported.
    if (isEmpty && !field.nullsCollide) return null;

    conditions.push(field.caseInsensitive ? sql`lower(coalesce(${column}, '')) = lower(${isEmpty ? '' : String(value)})` : sql`${column} = ${value}`);
  }

  const id = columns.id;
  if (row.id && id) conditions.push(ne(id as Parameters<typeof ne>[0], row.id as Parameters<typeof ne>[1]));

  const [duplicate] = await tx
    .select({ found: sql<number>`1` })
    .from(table)
    .where(and(...conditions))
    .limit(1);
  if (!duplicate) return null;

  return { ruleId: 'V-22', severity: 'error' as const, field: key.fields.at(-1)?.key, message: `${key.subject} sudah ada di tabel ini.` };
}
