import { requireCapability } from '@backend/auth/require-capability';
import { listDosenQuery } from '@backend/features/master/queries/list-dosen.query';
import { getDosenQuery } from '@backend/features/master/queries/get-dosen.query';
import type { DosenDetail } from '@backend/features/master/queries/get-dosen.query';
import { listRefOptionsForFormQuery } from '@backend/features/master/queries/list-ref-options-for-form.query';
import { getActivePeriodQuery } from '@backend/features/period/queries/get-active-period.query';
import { PageHeader } from '../../../shared/components/layout/page-header.component';
import { DosenTable } from '../components/dosen-table.component';

export async function MasterDosenScreen() {
  await requireCapability('master.manage');
  const rows = await listDosenQuery();
  const details = await Promise.all(rows.map((row) => getDosenQuery(row.id)));
  const detailsById = Object.fromEntries(details.filter((detail): detail is DosenDetail => detail !== null).map((detail) => [detail.id, detail]));
  const jabatanStrukturalOptions = await listRefOptionsForFormQuery('jabatan_struktural');
  const activePeriod = await getActivePeriodQuery();
  const years = activePeriod ? [activePeriod.ts3, activePeriod.ts2, activePeriod.ts1, activePeriod.ts] : [];

  return (
    <div>
      <PageHeader title="Dosen" />
      <DosenTable rows={rows} detailsById={detailsById} years={years} jabatanStrukturalOptions={jabatanStrukturalOptions} />
    </div>
  );
}
