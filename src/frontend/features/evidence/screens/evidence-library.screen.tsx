import { listEvidenceFilesQuery } from '@backend/features/evidence/queries/list-evidence-files.query';
import { PageHeader } from '../../../shared/components/layout/page-header.component';
import { EvidenceLibraryTable } from '../components/evidence-library-table.component';

export async function EvidenceLibraryScreen() {
  const rows = await listEvidenceFilesQuery();

  return (
    <div>
      <PageHeader title="Pustaka Bukti" />
      <EvidenceLibraryTable rows={rows} />
    </div>
  );
}
