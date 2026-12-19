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

/**
 * This phase's three Kriteria 5 routes, same hardcoded-per-screen shape every other criterion's
 * own preview screen uses — unfiltered here since this screen is `preview.view`-only (Kaprodi,
 * Admin Prodi), the same role set that already sees every other tab unfiltered.
 */
const KRITERIA_5_TABLES: CriterionTab[] = [
  { code: '5.1', href: '/kriteria-5/tata-kelola' },
  { code: '5.2', href: '/kriteria-5/sarana-pendidikan' },
  { code: 'Pratinjau', href: '/kriteria-5/pratinjau' },
];

/**
 * Pratinjau Kriteria 5 (PRD Expectation), same shape as `kriteria-4-pratinjau.screen.tsx`:
 * `getCriterionPreviewQuery(5)` → `CriterionPreviewAccordion`, nothing table-specific. Gated on
 * `preview.view` (Kaprodi, Admin Prodi only) — a DTPR would be redirected before reaching this
 * screen anyway (D-18), though Criterion 5 has no DTPR-reachable page at all (PRD §8.35: every
 * Kriteria 5 table is Prodi-owned).
 */
export async function Kriteria5PratinjauScreen() {
  await requireCapability('preview.view');
  const period = await getActivePeriodQuery();

  if (!period) return <NoPeriodState />;

  const preview = await getCriterionPreviewQuery(5);
  const readOnly = period.status === 'locked';

  return (
    <div>
      <CriterionTabs tables={KRITERIA_5_TABLES} activeCode="Pratinjau" />
      <PageHeader
        title="Pratinjau Tabel Resmi — 5. Akuntabilitas"
        actions={
          <ExportDownloadLink href="/api/export/kriteria/5" variant="outline" size="sm">
            <Download className="size-4" aria-hidden />
            Ekspor Kriteria 5 (.xlsx)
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
