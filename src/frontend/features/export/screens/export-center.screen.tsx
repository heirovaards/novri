import { formatAcademicYear } from '@shared/format/format-academic-year';
import { requireCapability } from '@backend/auth/require-capability';
import { getExportOverviewQuery } from '@backend/features/export/queries/get-export-overview.query';
import { LockedPeriodBanner } from '../../../shared/components/layout/locked-period-banner.component';
import { NoPeriodState } from '../../../shared/components/layout/no-period-state.component';
import { PageHeader } from '../../../shared/components/layout/page-header.component';
import { ExportCriterionList } from '../components/export-criterion-list.component';
import { ExportProgressCard } from '../components/export-progress-card.component';

/**
 * Export Centre (`/ekspor`, DESIGN §7.9, PRD FR-13): progress summary, full `.xlsx` / `.zip`
 * downloads, localhost OI-01 notice, and per-criterion / per-table preview and export links.
 * Gated on `export.run` (Kaprodi and Admin Prodi only).
 */
export async function ExportCenterScreen() {
  await requireCapability('export.run');

  const overview = await getExportOverviewQuery();
  if (!overview) {
    return (
      <div>
        <PageHeader title="Pratinjau & Ekspor LKPS" />
        <NoPeriodState />
      </div>
    );
  }

  const readOnly = overview.period.status === 'locked';
  const tsYear = formatAcademicYear(overview.period.ts.startYear);

  return (
    <div className="flex flex-col gap-4">
      <PageHeader title="Pratinjau & Ekspor LKPS" breadcrumb={`TS ${tsYear} · ${readOnly ? 'Terkunci' : 'Terbuka'}`} />
      {readOnly && overview.period.lockedAt ? <LockedPeriodBanner tsLabel={overview.period.ts.label} lockedAt={overview.period.lockedAt} /> : null}

      <ExportProgressCard overview={overview} />
      <ExportCriterionList overview={overview} />
    </div>
  );
}
