import { Lock } from 'lucide-react';
import { listEvidenceFilesQuery } from '@backend/features/evidence/queries/list-evidence-files.query';
import { getActivePeriodQuery } from '@backend/features/period/queries/get-active-period.query';
import { formatAcademicYear } from '@shared/format/format-academic-year';
import { PageHeader } from '../../../shared/components/layout/page-header.component';
import { EvidenceLibraryTable } from '../components/evidence-library-table.component';

export async function EvidenceLibraryScreen() {
  const [rows, period] = await Promise.all([listEvidenceFilesQuery(), getActivePeriodQuery()]);

  return (
    <div>
      <PageHeader title="Pustaka Bukti" />

      {/* Not the shared LockedPeriodBanner: its "hanya dapat dilihat dan diekspor" wording would
          be false here, because the library stays writable while a period is locked. */}
      {period?.status === 'locked' ? (
        <div className="bg-info-soft text-info-soft-fg mb-4 flex items-center gap-2 rounded-md px-4 py-3 text-sm">
          <Lock aria-hidden className="size-4 shrink-0" />
          <span>Periode TS {formatAcademicYear(period.ts.startYear)} terkunci. Berkas masih dapat diunggah, tetapi belum dapat ditautkan ke entri.</span>
        </div>
      ) : null}

      <EvidenceLibraryTable rows={rows} />
    </div>
  );
}
