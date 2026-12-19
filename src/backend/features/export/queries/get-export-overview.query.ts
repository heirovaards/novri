import type { PeriodSnapshotPayload } from '@shared/types/period-snapshot.type';
import type { ResolvedPeriod } from '@shared/types/period.type';
import type { TableStatus } from '@shared/types/table-status.type';
import { requireCapability } from '../../../auth/require-capability';
import { db } from '../../../db/client';
import { lkpsTableRegistry } from '../../../lkps/registry/lkps-table-registry';
import { computeAllTableStatuses } from '../../../lkps/workflow/compute-all-table-statuses';
import { loadAllEntryResults } from '../../../lkps/workflow/load-all-entry-results';
import { getCurrentProdiId } from '../../../shared/get-current-prodi-id';
import { getIdentitasStatusQuery, type IdentitasStatusResult } from '../../identitas/queries/get-identitas-status.query';
import { getActivePeriodQuery } from '../../period/queries/get-active-period.query';
import { loadLatestSnapshot } from '../lib/load-latest-snapshot';

export type ExportOverviewTableItem = {
  code: string;
  slug: string;
  title: string;
  status: TableStatus;
  isNihil: boolean;
  previewHref: string;
  exportHref: string;
};

export type ExportOverviewCriterion = {
  criterion: 1 | 2 | 3 | 4 | 5 | 6;
  label: string;
  completeCount: number;
  totalCount: number;
  previewHref: string;
  exportHref: string;
  tables: ExportOverviewTableItem[];
};

export type ExportOverview = {
  period: ResolvedPeriod;
  completeTables: number;
  totalTables: number;
  incompleteTables: number;
  unverifiedEntries: number;
  missingEvidenceEntries: number;
  identitas: IdentitasStatusResult & { previewHref: string };
  criteria: ExportOverviewCriterion[];
  isLocalhost: boolean;
};

const CRITERION_LABELS: Record<1 | 2 | 3 | 4 | 5 | 6, string> = {
  1: '1. Budaya Mutu',
  2: '2. Relevansi Pendidikan',
  3: '3. Relevansi Penelitian',
  4: '4. Relevansi PkM',
  5: '5. Akuntabilitas',
  6: '6. Diferensiasi Misi',
};

function detectLocalhostBaseUrl(): boolean {
  const raw = process.env.PUBLIC_BASE_URL ?? 'http://localhost:3000';
  try {
    const hostname = new URL(raw).hostname.toLowerCase();
    return hostname === 'localhost' || hostname === '127.0.0.1' || hostname === '::1';
  } catch {
    return true;
  }
}

function buildOverviewFromSnapshot(period: ResolvedPeriod, payload: PeriodSnapshotPayload): ExportOverview {
  const byCode = new Map(payload.tables.map((table) => [table.code, table]));
  const totalTables = lkpsTableRegistry.length;

  const criteria: ExportOverviewCriterion[] = ([1, 2, 3, 4, 5, 6] as const).map((criterion) => {
    const defs = lkpsTableRegistry.filter((def) => def.criterion === criterion);
    const tables: ExportOverviewTableItem[] = defs.map((def) => {
      const model = byCode.get(def.code);
      return {
        code: def.code,
        slug: def.slug,
        title: def.title,
        status: model?.status ?? 'not_started',
        isNihil: model?.isNihil ?? false,
        previewHref: `/kriteria-${criterion}/pratinjau`,
        exportHref: `/api/export/tabel/${def.slug}`,
      };
    });

    return {
      criterion,
      label: CRITERION_LABELS[criterion],
      completeCount: tables.filter((table) => table.status === 'complete').length,
      totalCount: tables.length,
      previewHref: `/kriteria-${criterion}/pratinjau`,
      exportHref: `/api/export/kriteria/${criterion}`,
      tables,
    };
  });

  const completeTables = criteria.reduce((sum, item) => sum + item.completeCount, 0);

  return {
    period,
    completeTables,
    totalTables,
    incompleteTables: totalTables - completeTables,
    unverifiedEntries: payload.summary.unverifiedEntries,
    missingEvidenceEntries: payload.summary.missingEvidenceEntries,
    identitas: {
      overall: payload.identitasStatus.overall,
      parts: payload.identitasStatus.parts,
      previewHref: '/identitas/pengusul',
    },
    criteria,
    isLocalhost: detectLocalhostBaseUrl(),
  };
}

/**
 * Data for `/ekspor` (DESIGN §7.9, Phase 16 step 8): overall completion progress (x / 31),
 * unverified and missing-evidence counts, Identitas status, and per-criterion table lists with
 * preview and export links. Gated on `export.run` (Kaprodi, Admin Prodi).
 *
 * When the active period is locked, computes the overview from the latest `period_snapshot` so
 * post-lock master-data edits never alter the locked overview (FR-15 AC4), falling back to live
 * computation only if no snapshot row exists.
 */
export async function getExportOverviewQuery(): Promise<ExportOverview | null> {
  await requireCapability('export.run');

  const period = await getActivePeriodQuery();
  if (!period) return null;

  if (period.status === 'locked') {
    const snapshot = await loadLatestSnapshot(db, period.id);
    if (snapshot) {
      return buildOverviewFromSnapshot(period, snapshot.compiled);
    }
  }

  const prodiId = await getCurrentProdiId();
  const [statuses, resultsByEntity, identitasStatus] = await Promise.all([
    computeAllTableStatuses(db, { prodiId, period }),
    loadAllEntryResults(db, { prodiId, period }),
    getIdentitasStatusQuery(),
  ]);

  const allRows = [...resultsByEntity.values()].flat();
  const unverifiedEntries = allRows.filter((row) => row.row.status !== 'verified').length;
  const missingEvidenceEntries = allRows.filter((row) => row.violations.some((violation) => violation.ruleId === 'V-02')).length;

  const totalTables = lkpsTableRegistry.length;
  const completeTables = lkpsTableRegistry.filter((def) => statuses[def.code]?.status === 'complete').length;

  const criteria: ExportOverviewCriterion[] = ([1, 2, 3, 4, 5, 6] as const).map((criterion) => {
    const defs = lkpsTableRegistry.filter((def) => def.criterion === criterion);
    const tables: ExportOverviewTableItem[] = defs.map((def) => {
      const result = statuses[def.code];
      return {
        code: def.code,
        slug: def.slug,
        title: def.title,
        status: result?.status ?? 'not_started',
        isNihil: result?.isNihil ?? false,
        previewHref: `/kriteria-${criterion}/pratinjau`,
        exportHref: `/api/export/tabel/${def.slug}`,
      };
    });

    return {
      criterion,
      label: CRITERION_LABELS[criterion],
      completeCount: tables.filter((table) => table.status === 'complete').length,
      totalCount: tables.length,
      previewHref: `/kriteria-${criterion}/pratinjau`,
      exportHref: `/api/export/kriteria/${criterion}`,
      tables,
    };
  });

  return {
    period,
    completeTables,
    totalTables,
    incompleteTables: totalTables - completeTables,
    unverifiedEntries,
    missingEvidenceEntries,
    identitas: {
      overall: identitasStatus?.overall ?? 'not_started',
      parts: identitasStatus?.parts ?? [],
      previewHref: '/identitas/pengusul',
    },
    criteria,
    isLocalhost: detectLocalhostBaseUrl(),
  };
}
