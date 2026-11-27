import { requireCapability } from '@backend/auth/require-capability';
import { getActivePeriodQuery } from '@backend/features/period/queries/get-active-period.query';
import { getCriterionPreviewQuery } from '@backend/features/export/queries/get-criterion-preview.query';
import { NoPeriodState } from '../../../shared/components/layout/no-period-state.component';
import { LockedPeriodBanner } from '../../../shared/components/layout/locked-period-banner.component';
import { CriterionTabs } from '../../../shared/components/layout/criterion-tabs.component';
import type { CriterionTab } from '../../../shared/components/layout/criterion-tabs.component';
import { CriterionPreviewAccordion } from '../../../shared/components/lkps/criterion-preview-accordion.component';

/**
 * Only 2.A.1–2.A.3 exist yet (Phases 10–11 add 2.B–2.D); listing the other eight here would link
 * to pages `planned-pages.ts` still carries, not real ones — the same reasoning
 * `table-2a1-data-mahasiswa.screen.tsx`'s own `KRITERIA_2_TABLES` gives for the identical list.
 */
const KRITERIA_2_TABLES: CriterionTab[] = [
  { code: '2.A.1', href: '/kriteria-2/data-mahasiswa' },
  { code: '2.A.2', href: '/kriteria-2/asal-mahasiswa' },
  { code: '2.A.3', href: '/kriteria-2/kondisi-mahasiswa' },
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
      {readOnly && period.lockedAt ? <LockedPeriodBanner tsLabel={period.ts.label} lockedAt={period.lockedAt} /> : null}

      <CriterionPreviewAccordion tables={preview?.tables ?? []} issueHrefs={preview?.issueHrefs} />
    </div>
  );
}
