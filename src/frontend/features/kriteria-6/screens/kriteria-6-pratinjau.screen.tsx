import { Download } from 'lucide-react';
import { requireCapability } from '@backend/auth/require-capability';
import { getActivePeriodQuery } from '@backend/features/period/queries/get-active-period.query';
import { getCriterionPreviewQuery } from '@backend/features/export/queries/get-criterion-preview.query';
import { NoPeriodState } from '../../../shared/components/layout/no-period-state.component';
import { LockedPeriodBanner } from '../../../shared/components/layout/locked-period-banner.component';
import { PageHeader } from '../../../shared/components/layout/page-header.component';
import { CriterionTabs } from '../../../shared/components/layout/criterion-tabs.component';
import type { CriterionTab } from '../../../shared/components/layout/criterion-tabs.component';
import { CriterionPreviewAccordion } from '../../../shared/components/lkps/criterion-preview-accordion.component';
import { ExportDownloadLink } from '../../../shared/components/lkps/export-download-link.component';

/** This phase's two Kriteria 6 routes — Criterion 6 has only one official table. */
const KRITERIA_6_TABLES: CriterionTab[] = [
  { code: '6', href: '/kriteria-6/visi-misi' },
  { code: 'Pratinjau', href: '/kriteria-6/pratinjau' },
];

/**
 * Pratinjau Kriteria 6 (PRD Expectation), same shape as every other criterion's own preview
 * screen: `getCriterionPreviewQuery(6)` → `CriterionPreviewAccordion`. Gated on `preview.view`
 * (Kaprodi, Admin Prodi only).
 */
export async function Kriteria6PratinjauScreen() {
  await requireCapability('preview.view');
  const period = await getActivePeriodQuery();

  if (!period) return <NoPeriodState />;

  const preview = await getCriterionPreviewQuery(6);
  const readOnly = period.status === 'locked';

  return (
    <div>
      <CriterionTabs tables={KRITERIA_6_TABLES} activeCode="Pratinjau" />
      <PageHeader
        title="Pratinjau Tabel Resmi — 6. Diferensiasi Misi"
        actions={
          <ExportDownloadLink href="/api/export/kriteria/6" variant="outline" size="sm">
            <Download className="size-4" aria-hidden />
            Ekspor Kriteria 6 (.xlsx)
          </ExportDownloadLink>
        }
      />
      {readOnly && period.lockedAt ? <LockedPeriodBanner tsLabel={period.ts.label} lockedAt={period.lockedAt} /> : null}
      <p className="mb-3 rounded-md bg-info-soft px-3 py-2 text-[13px] leading-[19px] text-info-soft-fg">
        Hanya baca. Tabel disusun otomatis dari data yang diinput.
      </p>

      <CriterionPreviewAccordion tables={preview?.tables ?? []} issueHrefs={preview?.issueHrefs} exportHrefs={preview?.exportHrefs} />
    </div>
  );
}
