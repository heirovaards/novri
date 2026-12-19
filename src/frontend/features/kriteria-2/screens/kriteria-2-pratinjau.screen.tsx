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
 * 2.A.1–2.A.3 and (phase 10) 2.B.1–2.B.3 exist now; 2.B.4–2.D still don't (phase 11), so listing
 * those here would link to pages `planned-pages.ts` still carries, not real ones — the same
 * reasoning `table-2a1-data-mahasiswa.screen.tsx`'s own `KRITERIA_2_TABLES` gives for its list.
 * This screen is `preview.view`-only (Kaprodi, Admin Prodi), so 2.B.2 needs no Dosen-filter here.
 */
const KRITERIA_2_TABLES: CriterionTab[] = [
  { code: '2.A.1', href: '/kriteria-2/data-mahasiswa' },
  { code: '2.A.2', href: '/kriteria-2/asal-mahasiswa' },
  { code: '2.A.3', href: '/kriteria-2/kondisi-mahasiswa' },
  { code: '2.B.1', href: '/kriteria-2/isi-pembelajaran' },
  { code: '2.B.2', href: '/kriteria-2/pemetaan-cpl-pl' },
  { code: '2.B.3', href: '/kriteria-2/peta-pemenuhan-cpl' },
  { code: '2.B.4–2.B.5', href: '/kriteria-2/data-lulusan' },
  { code: '2.B.6', href: '/kriteria-2/kepuasan-pengguna' },
  { code: '2.C', href: '/kriteria-2/fleksibilitas-pembelajaran' },
  { code: '2.D', href: '/kriteria-2/rekognisi-lulusan' },
  { code: 'Pratinjau', href: '/kriteria-2/pratinjau' },
];

/**
 * Pratinjau Kriteria 2 (PRD Expectation, phase 09): `getCriterionPreviewQuery(2)` →
 * `CriterionPreviewAccordion`, nothing table-specific per the standard recipe's step 9 — unlike
 * Kriteria 1, there is no out-of-table attachment to show above the accordion. 2.B–2.D stay
 * unregistered in `compilerRegistry` until Phases 10–11, and `compileCriterion` already skips a
 * code with no compiler, so the preview renders whatever of 2.A.1–2.A.3 is there and nothing more.
 *
 * Gated on `preview.view` (Kaprodi, Admin Prodi only), matching `getCriterionPreviewQuery`'s own
 * guard.
 */
export async function Kriteria2PratinjauScreen() {
  await requireCapability('preview.view');
  const period = await getActivePeriodQuery();

  if (!period) return <NoPeriodState />;

  const preview = await getCriterionPreviewQuery(2);
  const readOnly = period.status === 'locked';

  return (
    <div>
      <CriterionTabs tables={KRITERIA_2_TABLES} activeCode="Pratinjau" />
      <PageHeader
        title="Pratinjau Tabel Resmi — 2. Relevansi Pendidikan"
        actions={
          <ExportDownloadLink href="/api/export/kriteria/2" variant="outline" size="sm">
            <Download className="size-4" aria-hidden />
            Ekspor Kriteria 2 (.xlsx)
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
