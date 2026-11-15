import { requireCapability } from '@backend/auth/require-capability';
import { listMahasiswaQuery } from '@backend/features/master/queries/list-mahasiswa.query';
import { getMahasiswaQuery } from '@backend/features/master/queries/get-mahasiswa.query';
import type { MahasiswaDetail } from '@backend/features/master/queries/get-mahasiswa.query';
import { listAcademicYearsQuery } from '@backend/features/period/queries/list-academic-years.query';
import { PageHeader } from '../../../shared/components/layout/page-header.component';
import { MahasiswaTable } from '../components/mahasiswa-table.component';

export async function MasterMahasiswaScreen() {
  await requireCapability('master.manage');
  const rows = await listMahasiswaQuery();
  const details = await Promise.all(rows.map((row) => getMahasiswaQuery(row.id)));
  const detailsById = Object.fromEntries(details.filter((detail): detail is MahasiswaDetail => detail !== null).map((detail) => [detail.id, detail]));
  const academicYears = await listAcademicYearsQuery();

  return (
    <div>
      <PageHeader title="Mahasiswa" />
      <MahasiswaTable rows={rows} detailsById={detailsById} academicYears={academicYears} />
    </div>
  );
}
