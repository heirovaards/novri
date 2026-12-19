import { eq } from 'drizzle-orm';
import type { EntityType } from '@shared/types/entity-type.type';
import type { ResolvedPeriod } from '@shared/types/period.type';
import type { SnapshotIdentitasPart, SnapshotIdentitasStatus } from '@shared/types/period-snapshot.type';
import type { TableStatus } from '@shared/types/table-status.type';
import type { db } from '../../../db/client';
import { periodTableFlagTable } from '../../../db/tables/period-table-flag.table';
import { lkpsTableRegistry } from '../../../lkps/registry/lkps-table-registry';
import { runEntryRulesForRows } from '../../../lkps/validation/run-entry-rules-for-rows';
import type { TableRuleResult } from '../../../lkps/validation/run-table-rules';
import { computeTableStatus } from '../../../lkps/workflow/compute-table-status';
import { entityRegistry } from '../../../lkps/workflow/entity-registry';
import { getEntityConfig } from '../../../lkps/workflow/get-entity-config';
import { listPeriodEntries } from '../../../lkps/workflow/list-period-entries';

type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];

export type SubmissionCheckIncompleteTable = {
  code: string;
  title: string;
  criterion: 1 | 2 | 3 | 4 | 5 | 6;
  status: TableStatus;
  verifiedCount: number;
  submittedCount: number;
  draftOrReturnedCount: number;
  missingEvidenceCount: number;
  unresolvedWarningCount: number;
};

export type SubmissionCheckCriterionGroup = {
  criterion: 1 | 2 | 3 | 4 | 5 | 6;
  label: string;
  completeCount: number;
  totalCount: number;
  incompleteTables: SubmissionCheckIncompleteTable[];
};

export type PeriodSubmissionCheck = {
  periodId: string;
  completeTables: number;
  totalTables: number;
  incompleteTableCount: number;
  incompleteTables: SubmissionCheckIncompleteTable[];
  incompleteByCriterion: SubmissionCheckCriterionGroup[];
  identitas: SnapshotIdentitasStatus;
  waitingSubmittedCount: number;
  unverifiedEntries: number;
  unresolvedWarningCount: number;
  missingEvidenceCount: number;
  hasGaps: boolean;
};

const CRITERION_LABELS: Record<1 | 2 | 3 | 4 | 5 | 6, string> = {
  1: '1. Budaya Mutu',
  2: '2. Relevansi Pendidikan',
  3: '3. Relevansi Penelitian',
  4: '4. Relevansi PkM',
  5: '5. Akuntabilitas',
  6: '6. Diferensiasi Misi',
};

const IDENTITAS_PARTS: { key: SnapshotIdentitasPart['key']; label: string; entityType: EntityType }[] = [
  { key: 'pengusul', label: 'Identitas Pengusul', entityType: 'identitas_pengusul' },
  { key: 'daftar_ps', label: 'Daftar Program Studi di UPPS', entityType: 'upps_program' },
  { key: 'tim_penyusun', label: 'Identitas Tim Penyusun', entityType: 'tim_penyusun' },
];

const MINIMUM_WARNING_NOTE_LENGTH = 5;

function hasUnresolvedWarning(entry: TableRuleResult): boolean {
  const warnings = entry.violations.filter((violation) => violation.severity === 'warning');
  if (warnings.length === 0) return false;
  if (entry.row.status === 'draft' || entry.row.status === 'returned') return true;
  const notes = (entry.row.warningNotes ?? {}) as Record<string, unknown>;
  return warnings.some((warning) => {
    const raw = notes[warning.ruleId];
    return typeof raw !== 'string' || raw.trim().length < MINIMUM_WARNING_NOTE_LENGTH;
  });
}

function computeIdentitasPartStatus(entries: TableRuleResult[]): TableStatus {
  if (entries.length === 0) return 'not_started';
  const statuses = entries.map((entry) => String(entry.row.status));
  if (statuses.some((status) => status === 'draft' || status === 'returned')) return 'incomplete';
  if (entries.some((entry) => entry.violations.some((violation) => violation.severity === 'error'))) return 'incomplete';
  return statuses.includes('submitted') ? 'awaiting_verification' : 'complete';
}

function combineIdentitasStatuses(statuses: TableStatus[]): TableStatus {
  if (statuses.every((status) => status === 'complete')) return 'complete';
  if (statuses.every((status) => status === 'not_started')) return 'not_started';
  if (statuses.some((status) => status === 'not_started' || status === 'incomplete')) return 'incomplete';
  return 'awaiting_verification';
}

/**
 * Computes the complete pre-submission readiness check for one period (FR-15 AC1-AC2).
 *
 * Runs uncached and sequentially on `tx` rather than through React's `cache()`-wrapped
 * `loadAllEntryResults`: `submitPeriodAction` invokes this inside a `withActor` transaction where
 * cached render-scoped reads would be unsafe and concurrent queries on one pg client would collide.
 */
export async function computePeriodSubmissionCheck(
  tx: typeof db | Tx,
  args: { prodiId: string; period: ResolvedPeriod },
): Promise<PeriodSubmissionCheck> {
  const flagRows = await tx
    .select({ tableCode: periodTableFlagTable.tableCode, isNihil: periodTableFlagTable.isNihil, note: periodTableFlagTable.note })
    .from(periodTableFlagTable)
    .where(eq(periodTableFlagTable.periodId, args.period.id));
  const flags = new Map(flagRows.map((row) => [row.tableCode, { isNihil: row.isNihil, note: row.note }]));

  const resultsByEntity = new Map<EntityType, TableRuleResult[]>();
  for (const entityType of new Set(entityRegistry.map((config) => config.entityType))) {
    const rows = await listPeriodEntries(tx, { prodiId: args.prodiId, period: args.period, entityType });
    resultsByEntity.set(entityType, await runEntryRulesForRows(tx, { prodiId: args.prodiId, period: args.period, entityType, entries: rows }));
  }

  const incompleteTables: SubmissionCheckIncompleteTable[] = [];
  const completeByCriterion = new Map<1 | 2 | 3 | 4 | 5 | 6, number>();
  const totalByCriterion = new Map<1 | 2 | 3 | 4 | 5 | 6, number>();

  for (const definition of lkpsTableRegistry) {
    totalByCriterion.set(definition.criterion, (totalByCriterion.get(definition.criterion) ?? 0) + 1);
    const config = getEntityConfig(definition.entityType);
    const entries = (resultsByEntity.get(definition.entityType) ?? []).filter((entry) => config.tableCodes(entry.row).includes(definition.code));

    const statusResult = await computeTableStatus(tx, {
      tableCode: definition.code,
      prodiId: args.prodiId,
      period: args.period,
      entries,
      flag: flags.get(definition.code) ?? null,
    });

    if (statusResult.status === 'complete') {
      completeByCriterion.set(definition.criterion, (completeByCriterion.get(definition.criterion) ?? 0) + 1);
    } else {
      incompleteTables.push({
        code: definition.code,
        title: definition.title,
        criterion: definition.criterion,
        status: statusResult.status,
        verifiedCount: entries.filter((entry) => entry.row.status === 'verified').length,
        submittedCount: entries.filter((entry) => entry.row.status === 'submitted').length,
        draftOrReturnedCount: entries.filter((entry) => entry.row.status === 'draft' || entry.row.status === 'returned').length,
        missingEvidenceCount: entries.filter((entry) => entry.violations.some((violation) => violation.ruleId === 'V-02')).length,
        unresolvedWarningCount: entries.filter((entry) => hasUnresolvedWarning(entry)).length,
      });
    }
  }

  const identitasParts: SnapshotIdentitasPart[] = IDENTITAS_PARTS.map((part) => {
    const entries = resultsByEntity.get(part.entityType) ?? [];
    return {
      ...part,
      entryCount: entries.length,
      status: computeIdentitasPartStatus(entries),
    };
  });
  const identitas: SnapshotIdentitasStatus = {
    overall: combineIdentitasStatuses(identitasParts.map((part) => part.status)),
    parts: identitasParts,
  };

  const incompleteByCriterion: SubmissionCheckCriterionGroup[] = ([1, 2, 3, 4, 5, 6] as const).map((criterion) => ({
    criterion,
    label: CRITERION_LABELS[criterion],
    completeCount: completeByCriterion.get(criterion) ?? 0,
    totalCount: totalByCriterion.get(criterion) ?? 0,
    incompleteTables: incompleteTables.filter((table) => table.criterion === criterion),
  }));

  const allRows = [...resultsByEntity.values()].flat();
  const waitingSubmittedCount = allRows.filter((entry) => entry.row.status === 'submitted').length;
  const unverifiedEntries = allRows.filter((entry) => entry.row.status !== 'verified').length;
  const missingEvidenceCount = allRows.filter((entry) => entry.violations.some((violation) => violation.ruleId === 'V-02')).length;
  const unresolvedWarningCount = allRows.filter((entry) => hasUnresolvedWarning(entry)).length;

  const totalTables = lkpsTableRegistry.length;
  const incompleteTableCount = incompleteTables.length;
  const completeTables = totalTables - incompleteTableCount;

  const hasGaps =
    incompleteTableCount > 0 ||
    identitas.overall !== 'complete' ||
    waitingSubmittedCount > 0 ||
    unresolvedWarningCount > 0 ||
    missingEvidenceCount > 0;

  return {
    periodId: args.period.id,
    completeTables,
    totalTables,
    incompleteTableCount,
    incompleteTables,
    incompleteByCriterion,
    identitas,
    waitingSubmittedCount,
    unverifiedEntries,
    unresolvedWarningCount,
    missingEvidenceCount,
    hasGaps,
  };
}
