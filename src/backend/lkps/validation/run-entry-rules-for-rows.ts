import { and, eq, inArray } from 'drizzle-orm';
import type { EntityType } from '@shared/types/entity-type.type';
import type { ResolvedPeriod } from '@shared/types/period.type';
import type { EwmpSksRange } from '@shared/types/prodi-settings.type';
import type { db } from '../../db/client';
import { evidenceLinkTable } from '../../db/tables/evidence-link.table';
import { loadProdiSetting } from '../../features/settings/lib/load-prodi-setting';
import { runEntryRules } from './run-entry-rules';
import type { TableRuleResult } from './run-table-rules';

type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];

type RunEntryRulesForRowsArgs = {
  prodiId: string;
  period: ResolvedPeriod;
  entityType: EntityType;
  entries: Record<string, unknown>[];
};

/** The default of PRD §10 V-06's `[CONFIRM A-02]` range, also in `get-validation-settings.query.ts`. */
const defaultEwmpSksRange: EwmpSksRange = { min: 12, max: 16 };

/**
 * `runTableRules`'s own row-checking body, callable with an `entityType` directly rather than a
 * `tableCode` — needed by `loadAllEntryResults` (phase 15) for the three Identitas entities,
 * which have no table code at all (`tableCodes: () => []`) and so no valid `getTableDefinition`
 * lookup to derive one from. Passing a borrowed/unrelated table code into `runTableRules` would
 * silently derive the *wrong* `entityType` from it (`getTableDefinition(code).entityType`), which
 * would load evidence under the wrong entity type and run the wrong entity's rules — this
 * function exists so that mistake has nowhere to happen.
 *
 * Evidence and settings are loaded once for the whole batch and handed to `runEntryRules`, so a
 * table of 500 entries costs two extra queries rather than a thousand.
 */
export async function runEntryRulesForRows(tx: typeof db | Tx, args: RunEntryRulesForRowsArgs): Promise<TableRuleResult[]> {
  if (args.entries.length === 0) return [];

  const evidence = await loadEvidence(tx, args.entityType, args.entries);
  const range = await loadProdiSetting<EwmpSksRange>(args.prodiId, 'ewmp_sks_range');
  const settings = { ewmpSksRange: range ?? defaultEwmpSksRange };

  const results: TableRuleResult[] = [];
  for (const row of args.entries) {
    const id = String(row.id);
    // Sequential: the rules share one transaction, whose connection cannot serve concurrent
    // queries, and V-22 asks the database a question per entry.
    const violations = await runEntryRules({
      tx: tx as Tx,
      prodiId: args.prodiId,
      period: args.period,
      entityType: args.entityType,
      row,
      evidence: evidence[id] ?? {},
      settings,
    });
    results.push({ entityType: args.entityType, id, row, violations });
  }
  return results;
}

async function loadEvidence(tx: typeof db | Tx, entityType: EntityType, rows: Record<string, unknown>[]): Promise<Record<string, Record<string, string[]>>> {
  const ids = rows.map((row) => String(row.id)).filter(Boolean);
  if (ids.length === 0) return {};

  const links = await tx
    .select({ entityId: evidenceLinkTable.entityId, slot: evidenceLinkTable.slot, fileId: evidenceLinkTable.fileId })
    .from(evidenceLinkTable)
    .where(and(eq(evidenceLinkTable.entityType, entityType), inArray(evidenceLinkTable.entityId, ids)));

  const byEntry: Record<string, Record<string, string[]>> = {};
  for (const link of links) {
    const slots = (byEntry[link.entityId] ??= {});
    (slots[link.slot] ??= []).push(link.fileId);
  }
  return byEntry;
}
