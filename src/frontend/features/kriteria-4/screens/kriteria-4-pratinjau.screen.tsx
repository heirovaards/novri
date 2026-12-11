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
 * This phase's seven Kriteria 4 routes, same hardcoded-per-screen shape every other Kriteria 4
 * screen uses — unfiltered here since this screen is `preview.view`-only (Kaprodi, Admin Prodi),
 * the same role set that already sees every other tab unfiltered.
 */
const KRITERIA_4_TABLES: CriterionTab[] = [
  { code: '4.A.1', href: '/kriteria-4/sarana-pkm' },
  { code: '4.A.2', href: '/kriteria-4/pkm' },
  { code: '4.C.1', href: '/kriteria-4/kerjasama-pkm' },
  { code: '4.C.2', href: '/kriteria-4/diseminasi-pkm' },
  { code: '4.C.3', href: '/kriteria-4/hki-pkm' },
  { code: 'Pratinjau', href: '/kriteria-4/pratinjau' },
];

/**
 * Pratinjau Kriteria 4 (PRD Expectation), same shape as `kriteria-3-pratinjau.screen.tsx`:
 * `getCriterionPreviewQuery(4)` → `CriterionPreviewAccordion`, nothing table-specific. Gated on
 * `preview.view` (Kaprodi, Admin Prodi only) — a DTPR (`entries.manage_own` only) is redirected
 * before reaching this screen at all (D-18).
 */
export async function Kriteria4PratinjauScreen() {
  await requireCapability('preview.view');
  const period = await getActivePeriodQuery();

  if (!period) return <NoPeriodState />;

  const preview = await getCriterionPreviewQuery(4);
  const readOnly = period.status === 'locked';

  return (
    <div>
      <CriterionTabs tables={KRITERIA_4_TABLES} activeCode="Pratinjau" />
      <PageHeader
        title="Pratinjau Tabel Resmi — 4. Relevansi PkM"
        actions={
          <ExportDownloadLink href="/api/export/kriteria/4" variant="outline" size="sm">
            <Download className="size-4" aria-hidden />
            Ekspor Kriteria 4 (.xlsx)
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
