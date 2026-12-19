import { canPerform } from '@shared/permissions/can-perform';
import { requireCapability } from '@backend/auth/require-capability';
import { getActivePeriodQuery } from '@backend/features/period/queries/get-active-period.query';
import { getDashboardKpisQuery } from '@backend/features/dashboard/queries/get-dashboard-kpis.query';
import { getCriterionCompletenessQuery } from '@backend/features/dashboard/queries/get-criterion-completeness.query';
import { getIndicatorValuesQuery } from '@backend/features/dashboard/queries/get-indicator-values.query';
import { getAccreditationScoreQuery } from '@backend/features/dashboard/queries/get-accreditation-score.query';
import { getMyTasksQuery } from '@backend/features/dashboard/queries/get-my-tasks.query';
import { getIdentitasPengusulQuery } from '@backend/features/identitas/queries/get-identitas-pengusul.query';
import { PageHeader } from '../../../shared/components/layout/page-header.component';
import { NoPeriodState } from '../../../shared/components/layout/no-period-state.component';
import { LockedPeriodBanner } from '../../../shared/components/layout/locked-period-banner.component';
import { DashboardKpiRow } from '../components/dashboard-kpi-row.component';
import { CriterionCompletenessCard } from '../components/criterion-completeness-card.component';
import { IndicatorValuesCard } from '../components/indicator-values-card.component';
import { AccreditationScoreCard } from '../components/accreditation-score-card.component';
import { MyTasksCard } from '../components/my-tasks-card.component';

/**
 * The real dashboard (PRD FR-14, §5 D-21): every role holds `dashboard.full` and sees the KPI
 * row, completeness card, indicator card, and (when linked to a Dosen) their own "Tugas Saya"
 * (`getMyTasksQuery` returns `null` when the caller has no linked Dosen).
 */
export async function DashboardScreen() {
  const user = await requireCapability('dashboard.full');

  const period = await getActivePeriodQuery();

  if (!period) {
    return (
      <div>
        <PageHeader title="Dashboard" />
        <NoPeriodState />
      </div>
    );
  }

  const [kpis, completeness, indicators, accreditationScore, myTasks, identitas] = await Promise.all([
    getDashboardKpisQuery(),
    getCriterionCompletenessQuery(),
    getIndicatorValuesQuery(),
    getAccreditationScoreQuery(),
    getMyTasksQuery(),
    getIdentitasPengusulQuery(),
  ]);

  const readOnly = period.status === 'locked';
  const canConfigureWeights = canPerform(user, 'settings.validation');

  return (
    <div className="flex flex-col gap-4">
      <PageHeader
        title="Dashboard"
        breadcrumb={`${period.ts.label} · ${readOnly ? 'Terkunci' : 'Terbuka'}${identitas?.peringkatLabel ? ` · Peringkat akreditasi terakhir: ${identitas.peringkatLabel}` : ''}`}
      />
      {readOnly && period.lockedAt ? <LockedPeriodBanner tsLabel={period.ts.label} lockedAt={period.lockedAt} /> : null}

      {kpis ? <DashboardKpiRow kpis={kpis} /> : null}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <div className="lg:col-span-2">{completeness ? <CriterionCompletenessCard rows={completeness} /> : null}</div>
        <div>{indicators ? <IndicatorValuesCard values={indicators} /> : null}</div>
      </div>
      {accreditationScore ? (
        <AccreditationScoreCard score={accreditationScore} canConfigureWeights={canConfigureWeights} />
      ) : null}
      {myTasks ? <div id="tugas-saya" /> : null}
      {myTasks ? <MyTasksCard tasks={myTasks} /> : null}
    </div>
  );
}
