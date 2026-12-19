import { requireCapability } from '@backend/auth/require-capability';
import { listMataKuliahQuery } from '@backend/features/master/queries/list-mata-kuliah.query';
import { getMataKuliahQuery } from '@backend/features/master/queries/get-mata-kuliah.query';
import type { MataKuliahDetail } from '@backend/features/master/queries/get-mata-kuliah.query';
import { PageHeader } from '../../../shared/components/layout/page-header.component';
import { TableImportButton } from '../../import/components/table-import-button.component';
import { MataKuliahTable } from '../components/mata-kuliah-table.component';

export async function MasterMataKuliahScreen() {
  await requireCapability('master.manage');
  const rows = await listMataKuliahQuery();
  const details = await Promise.all(rows.map((row) => getMataKuliahQuery(row.id)));
  const detailsById = Object.fromEntries(details.filter((detail): detail is MataKuliahDetail => detail !== null).map((detail) => [detail.id, detail]));

  return (
    <div>
      <PageHeader title="Mata Kuliah" actions={<TableImportButton importKey="mata-kuliah" />} />
      <MataKuliahTable rows={rows} detailsById={detailsById} />
    </div>
  );
}
