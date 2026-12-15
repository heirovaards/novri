import { requireCapability } from '@backend/auth/require-capability';
import { getActivePeriodQuery } from '@backend/features/period/queries/get-active-period.query';
import { PageHeader } from '../../../shared/components/layout/page-header.component';
import { ImportHubPanel } from '../components/import-hub-panel.component';

/** Central "Impor & Templat Excel" hub (`/impor`): every importable table, grouped, with its own template download and import trigger. */
export async function ImportHubScreen() {
  await requireCapability('import.run');
  const period = await getActivePeriodQuery();
  const periodClosed = !period || period.status === 'locked';

  return (
    <div>
      <PageHeader title="Impor & Templat Excel" breadcrumb="Laporan" />
      <ImportHubPanel periodClosed={periodClosed} />
    </div>
  );
}
