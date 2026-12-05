import { requireCapability } from '@backend/auth/require-capability';
import { getActivePeriodQuery } from '@backend/features/period/queries/get-active-period.query';
import { getCriterionPreviewQuery } from '@backend/features/export/queries/get-criterion-preview.query';
import { NoPeriodState } from '../../../shared/components/layout/no-period-state.component';
import { LockedPeriodBanner } from '../../../shared/components/layout/locked-period-banner.component';
import { CriterionTabs } from '../../../shared/components/layout/criterion-tabs.component';
import type { CriterionTab } from '../../../shared/components/layout/criterion-tabs.component';
import { CriterionPreviewAccordion } from '../../../shared/components/lkps/criterion-preview-accordion.component';

/**
 * This phase's seven Kriteria 3 routes, same hardcoded-per-screen shape every other Kriteria 3
 * screen uses (`table-3a2-penelitian.screen.tsx`'s own `kriteria3Tables`) — unfiltered here since
 * this screen is `preview.view`-only (Kaprodi, Admin Prodi), the same role set that already sees
 * every other tab unfiltered.
 */
const KRITERIA_3_TABLES: CriterionTab[] = [
  { code: '3.A.1', href: '/kriteria-3/sarana-penelitian' },
  { code: '3.A.2', href: '/kriteria-3/penelitian' },
  { code: '3.A.3', href: '/kriteria-3/pengembangan-dtpr' },
  { code: '3.C.1', href: '/kriteria-3/kerjasama-penelitian' },
  { code: '3.C.2', href: '/kriteria-3/publikasi' },
  { code: '3.C.3', href: '/kriteria-3/hki-penelitian' },
  { code: 'Pratinjau', href: '/kriteria-3/pratinjau' },
];

/**
 * Pratinjau Kriteria 3 (PRD Expectation), same shape as `kriteria-2-pratinjau.screen.tsx`:
 * `getCriterionPreviewQuery(3)` → `CriterionPreviewAccordion`, nothing table-specific. Gated on
 * `preview.view` (Kaprodi, Admin Prodi only) — a DTPR (`entries.manage_own` only) is redirected
 * before reaching this screen at all (D-18).
 */
export async function Kriteria3PratinjauScreen() {
  await requireCapability('preview.view');
  const period = await getActivePeriodQuery();

  if (!period) return <NoPeriodState />;

  const preview = await getCriterionPreviewQuery(3);
  const readOnly = period.status === 'locked';

  return (
    <div>
      <CriterionTabs tables={KRITERIA_3_TABLES} activeCode="Pratinjau" />
      {readOnly && period.lockedAt ? <LockedPeriodBanner tsLabel={period.ts.label} lockedAt={period.lockedAt} /> : null}

      <CriterionPreviewAccordion tables={preview?.tables ?? []} issueHrefs={preview?.issueHrefs} />
    </div>
  );
}
