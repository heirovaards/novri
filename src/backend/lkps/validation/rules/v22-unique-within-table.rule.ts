import type { EntityType } from '@shared/types/entity-type.type';
import { checkUniqueWithinTable } from '../check-unique-within-table';
import type { Rule } from '../rule.type';
import { uniqueKeys } from '../unique-keys';

/**
 * V-22 (PRD §10): no other live entry of this table shares the entry's key. The partial unique
 * indexes enforce it too; this rule is what gives the user the Indonesian message before the
 * database rejects the write with its own. In practice `saveEntry`'s own pre-write call to
 * `checkUniqueWithinTable` catches every real collision first, so this rarely fires — it stays
 * registered for "Periksa Semua" and table status, which check already-stored rows rather than
 * an incoming write.
 */
export const ruleV22UniqueWithinTable: Rule = {
  id: 'V-22',
  severity: 'error',
  appliesTo: Object.keys(uniqueKeys) as EntityType[],
  check: (ctx) => checkUniqueWithinTable(ctx.tx, ctx.prodiId, ctx.entityType, ctx.row as Record<string, unknown>),
};
