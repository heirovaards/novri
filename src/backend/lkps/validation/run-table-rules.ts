import { and, eq, inArray } from 'drizzle-orm';
import type { EntityType } from '@shared/types/entity-type.type';
import type { ResolvedPeriod } from '@shared/types/period.type';
import type { RuleViolation } from '@shared/types/action-result.type';
import type { EwmpSksRange } from '@shared/types/prodi-settings.type';
import type { db } from '../../db/client';
import { evidenceLinkTable } from '../../db/tables/evidence-link.table';
import { loadProdiSetting } from '../../features/settings/lib/load-prodi-setting';
import { getTableDefinition } from '../registry/get-table-definition';
import { listPeriodEntries } from '../workflow/list-period-entries';
import { runEntryRules } from './run-entry-rules';

type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];

/** One entry's result. `row` comes back so a caller can build its summary or read its status. */
export type TableRuleResult = {
  entityType: EntityType;
  id: string;
  row: Record<string, unknown>;
  violations: RuleViolation[];
};

type RunTableRulesArgs = {
  tableCode: string;
  prodiId: string;
  period: ResolvedPeriod;
  /** The entries to check, when the caller has already loaded them (`computeAllTableStatuses`). */
  entries?: Record<string, unknown>[];
};

/** The default of PRD §10 V-06's `[CONFIRM A-02]` range, also in `get-validation-settings.query.ts`. */
const defaultEwmpSksRange: EwmpSksRange = { min: 12, max: 16 };

/**
 * Every entry of one official table, each with its violations — "Periksa Semua" (FR-11.4) and
 * the validation half of table status.
 *
 * Evidence and settings are loaded once for the whole table and handed to `runEntryRules`, so a
 * table of 500 entries costs two extra queries rather than a thousand.
 */
export async function runTableRules(tx: typeof db | Tx, args: RunTableRulesArgs): Promise<TableRuleResult[]> {
  const definition = getTableDefinition(args.tableCode);
  const entityType = definition.entityType;

  const rows =
    args.entries ??
    (await listPeriodEntries(tx, { prodiId: args.prodiId, period: args.period, entityType, rowFilter: definition.rowFilter }));
  if (rows.length === 0) return [];

  const evidence = await loadEvidence(tx, entityType, rows);
  const range = await loadProdiSetting<EwmpSksRange>(args.prodiId, 'ewmp_sks_range');
  const settings = { ewmpSksRange: range ?? defaultEwmpSksRange };

  const results: TableRuleResult[] = [];
  for (const row of rows) {
    const id = String(row.id);
    // Sequential: the rules share one transaction, whose connection cannot serve concurrent
    // queries, and V-22 asks the database a question per entry.
    const violations = await runEntryRules({
      tx: tx as Tx,
      prodiId: args.prodiId,
      period: args.period,
      entityType,
      row,
      evidence: evidence[id] ?? {},
      settings,
    });
    results.push({ entityType, id, row, violations });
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
