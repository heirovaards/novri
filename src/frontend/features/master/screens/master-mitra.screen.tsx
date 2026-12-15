import { requireCapability } from '@backend/auth/require-capability';
import { listMitraQuery } from '@backend/features/master/queries/list-mitra.query';
import { getMitraQuery } from '@backend/features/master/queries/get-mitra.query';
import type { MitraDetail } from '@backend/features/master/queries/get-mitra.query';
import { listRefOptionsForFormQuery } from '@backend/features/master/queries/list-ref-options-for-form.query';
import { PageHeader } from '../../../shared/components/layout/page-header.component';
import { TableImportButton } from '../../import/components/table-import-button.component';
import { MitraTable } from '../components/mitra-table.component';

export async function MasterMitraScreen() {
  await requireCapability('master.manage');
  const rows = await listMitraQuery();
  const details = await Promise.all(rows.map((row) => getMitraQuery(row.id)));
  const detailsById = Object.fromEntries(details.filter((detail): detail is MitraDetail => detail !== null).map((detail) => [detail.id, detail]));
  const jenisOptions = await listRefOptionsForFormQuery('jenis_mitra');

  return (
    <div>
      <PageHeader title="Mitra" actions={<TableImportButton importKey="mitra" />} />
      <MitraTable rows={rows} detailsById={detailsById} jenisOptions={jenisOptions} />
    </div>
  );
}
