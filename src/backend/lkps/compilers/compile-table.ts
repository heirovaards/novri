import type { CompileCtx, TableModel } from '@shared/types/table-model.type';
import type { EntryStatus } from '@shared/types/entry-status.type';
import { DomainError } from '../../shared/domain-error';
import type { db } from '../../db/client';
import { getTableDefinition } from '../registry/get-table-definition';
import { runTableRules } from '../validation/run-table-rules';
import { computeTableStatus } from '../workflow/compute-table-status';
import { compilerRegistry } from './compiler-registry';
import { buildNihilRow } from './helpers/build-nihil-row';
import { collectTableIssues } from './helpers/collect-table-issues';

type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];

/**
 * One official table, compiled. The table's own compiler supplies the layout and the rows; this
 * adds the four things no compiler decides for itself, so all 31 tables get them identically:
 * Nihil, status, stats and issues.
 *
 * A Nihil table keeps its header, footer and notes and replaces only its body, because the
 * instrument still prints the table — it just has one row saying there is nothing to report
 * (PRD §4.7).
 */
export async function compileTable(tx: typeof db | Tx, code: string, ctx: CompileCtx): Promise<TableModel> {
  const definition = getTableDefinition(code);
  const key = `${ctx.period.instrumentVersion}:${definition.code}`;
  const compiler = compilerRegistry[key];
  if (!compiler) throw new DomainError('NOT_FOUND', `Tabel ${definition.code} belum memiliki compiler.`);

  const core = await compiler(tx, ctx);
  const entries = await runTableRules(tx, { tableCode: definition.code, prodiId: ctx.prodiId, period: ctx.period });
  const status = await computeTableStatus(tx, { tableCode: definition.code, prodiId: ctx.prodiId, period: ctx.period, entries });

  return {
    ...core,
    rows: status.isNihil ? [buildNihilRow(core.columnCount)] : core.rows,
    isNihil: status.isNihil,
    ...(status.nihilNote === null ? {} : { nihilNote: status.nihilNote }),
    status: status.status,
    stats: buildStats(entries),
    issues: await collectTableIssues(tx, { tableCode: definition.code, period: ctx.period, entries }),
  };
}

/** Counts entries, not violations: an entry breaking three rules counts once. */
function buildStats(entries: Awaited<ReturnType<typeof runTableRules>>): TableModel['stats'] {
  const statusOf = (entry: (typeof entries)[number]): EntryStatus => entry.row.status as EntryStatus;

  return {
    verified: entries.filter((entry) => statusOf(entry) === 'verified').length,
    submitted: entries.filter((entry) => statusOf(entry) === 'submitted').length,
    draftOrReturned: entries.filter((entry) => statusOf(entry) === 'draft' || statusOf(entry) === 'returned').length,
    missingEvidence: entries.filter((entry) => entry.violations.some((violation) => violation.ruleId === 'V-02')).length,
    errors: entries.filter((entry) => entry.violations.some((violation) => violation.severity === 'error')).length,
    warnings: entries.filter((entry) => entry.violations.some((violation) => violation.severity === 'warning')).length,
  };
}
