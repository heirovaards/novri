import { requireCapability } from '@backend/auth/require-capability';
import { canPerform } from '@shared/permissions/can-perform';
import { getActivePeriodQuery } from '@backend/features/period/queries/get-active-period.query';
import { listPeriodsQuery } from '@backend/features/period/queries/list-periods.query';
import { listAcademicYearsQuery } from '@backend/features/period/queries/list-academic-years.query';
import { PageHeader } from '../../../shared/components/layout/page-header.component';
import { PeriodManagementPanel } from '../components/period-management-panel.component';

export async function PeriodManagementScreen() {
  const user = await requireCapability('period.view');
  const [activePeriod, periods, academicYears] = await Promise.all([getActivePeriodQuery(), listPeriodsQuery(), listAcademicYearsQuery()]);

  const usedYearIds = new Set(periods.map((period) => period.tsYearId));
  const availableYears = academicYears.filter((year) => !usedYearIds.has(year.id));

  return (
    <div>
      <PageHeader title="Periode" />
      <PeriodManagementPanel
        activePeriod={activePeriod}
        periods={periods}
        availableYears={availableYears}
        canCreate={canPerform(user, 'period.create')}
      />
    </div>
  );
}
