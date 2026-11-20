import type { ResolvedPeriod } from '@shared/types/period.type';
import type { TableModel } from '@shared/types/table-model.type';
import type { db } from '../../../db/client';
import { getTableDefinition } from '../../registry/get-table-definition';
import { buildSummaryCtx } from '../../workflow/build-summary-ctx';
import { getEntityConfig } from '../../workflow/get-entity-config';
import type { TableRuleResult } from '../../validation/run-table-rules';

type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];

type CollectTableIssuesArgs = {
  tableCode: string;
  period: ResolvedPeriod;
  entries: TableRuleResult[];
};

/**
 * The issue line above a table (FR-12.4): one entry per problem, named well enough for a reader
 * to find it, and linkable.
 *
 * Only **errors** become issues. A warning has a note from whoever submitted it and does not stop
 * the entry counting, so listing it here would read as something to fix when it is not. An entry
 * breaking several rules appears once, under its first error — the entry's own form lists the
 * rest.
 */
export async function collectTableIssues(tx: typeof db | Tx, args: CollectTableIssuesArgs): Promise<TableModel['issues']> {
  const failing = args.entries.filter((entry) => entry.violations.some((violation) => violation.severity === 'error'));
  if (failing.length === 0) return [];

  const config = getEntityConfig(getTableDefinition(args.tableCode).entityType);
  const summaries = await buildSummaryCtx(
    tx,
    config,
    failing.map((entry) => entry.row),
    args.period,
  );

  return failing.map((entry) => {
    const firstError = entry.violations.find((violation) => violation.severity === 'error');
    return {
      entityType: entry.entityType,
      id: entry.id,
      label: config.summary(entry.row, summaries.get(entry.id) ?? { dosenNama: null, yearLabel: null, refLabel: null }),
      problem: firstError?.message ?? 'Entri tidak valid.',
    };
  });
}
