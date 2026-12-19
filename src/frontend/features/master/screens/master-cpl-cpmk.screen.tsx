import { requireCapability } from '@backend/auth/require-capability';
import { listCplWithCpmkQuery } from '@backend/features/master/queries/list-cpl-with-cpmk.query';
import { PageHeader } from '../../../shared/components/layout/page-header.component';
import { TableImportButton } from '../../import/components/table-import-button.component';
import { CplCpmkAccordion } from '../components/cpl-cpmk-accordion.component';

export async function MasterCplCpmkScreen() {
  await requireCapability('master.manage');
  const rows = await listCplWithCpmkQuery();

  return (
    <div>
      <PageHeader
        title="CPL & CPMK"
        actions={
          <div className="flex items-center gap-2">
            <TableImportButton importKey="cpl" label="Impor CPL" />
            <TableImportButton importKey="cpmk" label="Impor CPMK" />
          </div>
        }
      />
      <CplCpmkAccordion rows={rows} />
    </div>
  );
}
