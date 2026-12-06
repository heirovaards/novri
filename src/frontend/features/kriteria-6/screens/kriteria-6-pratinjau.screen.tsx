import { requireCapability } from '@backend/auth/require-capability';
import { getActivePeriodQuery } from '@backend/features/period/queries/get-active-period.query';
import { getCriterionPreviewQuery } from '@backend/features/export/queries/get-criterion-preview.query';
import { NoPeriodState } from '../../../shared/components/layout/no-period-state.component';
import { LockedPeriodBanner } from '../../../shared/components/layout/locked-period-banner.component';
import { CriterionTabs } from '../../../shared/components/layout/criterion-tabs.component';
import type { CriterionTab } from '../../../shared/components/layout/criterion-tabs.component';
import { CriterionPreviewAccordion } from '../../../shared/components/lkps/criterion-preview-accordion.component';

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
      {readOnly && period.lockedAt ? <LockedPeriodBanner tsLabel={period.ts.label} lockedAt={period.lockedAt} /> : null}

      <CriterionPreviewAccordion tables={preview?.tables ?? []} issueHrefs={preview?.issueHrefs} />
    </div>
  );
}
