import { requireCapability } from '@backend/auth/require-capability';
import { listProfilLulusanQuery } from '@backend/features/master/queries/list-profil-lulusan.query';
import { getProfilLulusanQuery } from '@backend/features/master/queries/get-profil-lulusan.query';
import type { ProfilLulusanDetail } from '@backend/features/master/queries/get-profil-lulusan.query';
import { PageHeader } from '../../../shared/components/layout/page-header.component';
import { TableImportButton } from '../../import/components/table-import-button.component';
import { ProfilLulusanTable } from '../components/profil-lulusan-table.component';

export async function MasterProfilLulusanScreen() {
  await requireCapability('master.manage');
  const rows = await listProfilLulusanQuery();
  const details = await Promise.all(rows.map((row) => getProfilLulusanQuery(row.id)));
  const detailsById = Object.fromEntries(details.filter((detail): detail is ProfilLulusanDetail => detail !== null).map((detail) => [detail.id, detail]));

  return (
    <div>
      <PageHeader title="Profil Lulusan" actions={<TableImportButton importKey="profil-lulusan" />} />
      <ProfilLulusanTable rows={rows} detailsById={detailsById} />
    </div>
  );
}
