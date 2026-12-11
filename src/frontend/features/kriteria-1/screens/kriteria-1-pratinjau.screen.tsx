import { Download } from 'lucide-react';
import { requireCapability } from '@backend/auth/require-capability';
import { getActivePeriodQuery } from '@backend/features/period/queries/get-active-period.query';
import { getPeriodAttachmentQuery } from '@backend/features/period/queries/get-period-attachment.query';
import { getCriterionPreviewQuery } from '@backend/features/export/queries/get-criterion-preview.query';
import { NoPeriodState } from '../../../shared/components/layout/no-period-state.component';
import { LockedPeriodBanner } from '../../../shared/components/layout/locked-period-banner.component';
import { PageHeader } from '../../../shared/components/layout/page-header.component';
import { CriterionTabs } from '../../../shared/components/layout/criterion-tabs.component';
import type { CriterionTab } from '../../../shared/components/layout/criterion-tabs.component';
import { CriterionPreviewAccordion } from '../../../shared/components/lkps/criterion-preview-accordion.component';
import { ExportDownloadLink } from '../../../shared/components/lkps/export-download-link.component';

/** See `pimpinan-unit-panel.component.tsx` for why this list is hardcoded rather than read from `appRoutes`. */
const KRITERIA_1_TABLES: CriterionTab[] = [
  { code: 'Gambar 1.A', href: '/kriteria-1/struktur-organisasi' },
  { code: '1.A.1', href: '/kriteria-1/pimpinan-unit' },
  { code: '1.A.2', href: '/kriteria-1/sumber-dana' },
  { code: '1.A.3', href: '/kriteria-1/penggunaan-dana' },
  { code: '1.A.4', href: '/kriteria-1/ewmp' },
  { code: '1.A.5', href: '/kriteria-1/kualifikasi-tendik' },
  { code: '1.B', href: '/kriteria-1/unit-spmi' },
  { code: 'Pratinjau', href: '/kriteria-1/pratinjau' },
];

/**
 * Pratinjau Kriteria 1 (PRD §8.4, FR-12.1): `getCriterionPreviewQuery(1)` → `CriterionPreviewAccordion`,
 * nothing table-specific per the standard recipe's step 9. The one piece this phase adds above the
 * accordion is the Gambar 1.A status line the phase file asks for — Gambar 1.A is a period
 * attachment, not one of the 31 tables, so `compileCriterion` never sees it and the accordion alone
 * would leave it out of the preview entirely.
 *
 * Gated on `preview.view` (Kaprodi, Admin Prodi only), matching `getCriterionPreviewQuery`'s own
 * guard and TRD's "Pratinjau tab for users with `preview.view`" rule.
 */
export async function Kriteria1PratinjauScreen() {
  await requireCapability('preview.view');
  const period = await getActivePeriodQuery();

  if (!period) return <NoPeriodState />;

  const [preview, orgChart] = await Promise.all([getCriterionPreviewQuery(1), getPeriodAttachmentQuery('org_chart')]);

  const readOnly = period.status === 'locked';

  return (
    <div>
      <CriterionTabs tables={KRITERIA_1_TABLES} activeCode="Pratinjau" />
      <PageHeader
        title="Pratinjau Tabel Resmi — 1. Budaya Mutu"
        actions={
          <ExportDownloadLink href="/api/export/kriteria/1" variant="outline" size="sm">
            <Download className="size-4" aria-hidden />
            Ekspor Kriteria 1 (.xlsx)
          </ExportDownloadLink>
        }
      />
      {readOnly && period.lockedAt ? <LockedPeriodBanner tsLabel={period.ts.label} lockedAt={period.lockedAt} /> : null}
      <p className="mb-3 rounded-md bg-info-soft px-3 py-2 text-[13px] leading-[19px] text-info-soft-fg">
        Hanya baca. Tabel disusun otomatis dari data yang diinput.
      </p>

      <p className="mb-4 text-[13px] leading-[19px] text-muted-foreground">Gambar 1.A: {orgChart ? orgChart.name : 'Belum diunggah'}</p>

      <CriterionPreviewAccordion tables={preview?.tables ?? []} issueHrefs={preview?.issueHrefs} exportHrefs={preview?.exportHrefs} />
    </div>
  );
}
