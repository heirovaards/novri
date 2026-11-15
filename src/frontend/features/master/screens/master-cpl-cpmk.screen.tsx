import { requireCapability } from '@backend/auth/require-capability';
import { listCplWithCpmkQuery } from '@backend/features/master/queries/list-cpl-with-cpmk.query';
import { PageHeader } from '../../../shared/components/layout/page-header.component';
import { CplCpmkAccordion } from '../components/cpl-cpmk-accordion.component';

export async function MasterCplCpmkScreen() {
  await requireCapability('master.manage');
  const rows = await listCplWithCpmkQuery();

  return (
    <div>
      <PageHeader title="CPL & CPMK" />
      <CplCpmkAccordion rows={rows} />
    </div>
  );
}
