import { redirect } from 'next/navigation';
import { requireSessionUser } from '@backend/auth/require-session-user';
import { canPerform } from '@shared/permissions/can-perform';
import { appRoutes } from '@shared/constants/app-routes';
import { getActivePeriodQuery } from '@backend/features/period/queries/get-active-period.query';
import { getDashboardKpisQuery } from '@backend/features/dashboard/queries/get-dashboard-kpis.query';
import { getCriterionCompletenessQuery } from '@backend/features/dashboard/queries/get-criterion-completeness.query';
import { getIndicatorValuesQuery } from '@backend/features/dashboard/queries/get-indicator-values.query';
import { getMyTasksQuery } from '@backend/features/dashboard/queries/get-my-tasks.query';
import { getIdentitasPengusulQuery } from '@backend/features/identitas/queries/get-identitas-pengusul.query';
import { PageHeader } from '../../../shared/components/layout/page-header.component';
import { NoPeriodState } from '../../../shared/components/layout/no-period-state.component';
import { LockedPeriodBanner } from '../../../shared/components/layout/locked-period-banner.component';
import { DashboardKpiRow } from '../components/dashboard-kpi-row.component';
import { CriterionCompletenessCard } from '../components/criterion-completeness-card.component';
import { IndicatorValuesCard } from '../components/indicator-values-card.component';
import { MyTasksCard } from '../components/my-tasks-card.component';

/**
 * The real dashboard (PRD FR-14), replacing the Phase 02 placeholder. Composed by capability, not
 * by role directly — `dashboard.full` (Kaprodi, Admin Prodi) gets the KPI row, completeness card,
 * indicator card and (when linked to a Dosen) their own "Tugas Saya"; `dashboard.my_tasks` alone
 * (DTPR, Dosen) gets only "Tugas Saya", full width. Admin Sistem holds neither capability and
 * never reaches this screen — `getLandingPath` (Phase 02) already sends them to `/admin/pengguna`.
 */
export async function DashboardScreen() {
  const user = await requireSessionUser();
  const hasFull = canPerform(user, 'dashboard.full');
  const hasMyTasks = canPerform(user, 'dashboard.my_tasks');
  // Admin Sistem holds neither capability; the landing redirect already sends them to
  // `/admin/pengguna`, but a direct visit to `/dashboard` must still be turned away (Phase 02's
  // own placeholder did the same check).
  if (!hasFull && !hasMyTasks) redirect(appRoutes.forbidden);

  const period = await getActivePeriodQuery();

  if (!period) {
    return (
      <div>
        <PageHeader title="Dashboard" />
        <NoPeriodState />
      </div>
    );
  }

  const [kpis, completeness, indicators, myTasks, identitas] = await Promise.all([
    hasFull ? getDashboardKpisQuery() : Promise.resolve(null),
    hasFull ? getCriterionCompletenessQuery() : Promise.resolve(null),
    hasFull ? getIndicatorValuesQuery() : Promise.resolve(null),
    hasMyTasks ? getMyTasksQuery() : Promise.resolve(null),
    // PRD FR-14.3: shown only as part of the full view's own header.
    hasFull ? getIdentitasPengusulQuery() : Promise.resolve(null),
  ]);

  const readOnly = period.status === 'locked';

  return (
    <div className="flex flex-col gap-4">
      <PageHeader
        title="Dashboard"
        breadcrumb={`${period.ts.label} · ${readOnly ? 'Terkunci' : 'Terbuka'}${identitas?.peringkatLabel ? ` · Peringkat akreditasi terakhir: ${identitas.peringkatLabel}` : ''}`}
      />
      {readOnly && period.lockedAt ? <LockedPeriodBanner tsLabel={period.ts.label} lockedAt={period.lockedAt} /> : null}

      {hasFull ? (
        <>
          {kpis ? <DashboardKpiRow kpis={kpis} /> : null}
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
            <div className="lg:col-span-2">{completeness ? <CriterionCompletenessCard rows={completeness} /> : null}</div>
            <div>{indicators ? <IndicatorValuesCard values={indicators} /> : null}</div>
          </div>
          {myTasks ? <div id="tugas-saya" /> : null}
          {myTasks ? <MyTasksCard tasks={myTasks} /> : null}
        </>
      ) : hasMyTasks && myTasks ? (
        <>
          <div id="tugas-saya" />
          <MyTasksCard tasks={myTasks} />
        </>
      ) : null}
    </div>
  );
}
