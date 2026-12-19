import { requireCapability } from '@backend/auth/require-capability';
import { canPerform } from '@shared/permissions/can-perform';
import { getActivePeriodQuery } from '@backend/features/period/queries/get-active-period.query';
import { getTableStatusQuery } from '@backend/features/period/queries/get-table-status.query';
import { getKurikulumPemetaanQuery } from '@backend/features/kriteria-2/queries/get-kurikulum-pemetaan.query';
import { getCplProfilLulusanMatrixQuery } from '@backend/features/kriteria-2/queries/get-cpl-profil-lulusan-matrix.query';
import { NoPeriodState } from '../../../shared/components/layout/no-period-state.component';
import { LockedPeriodBanner } from '../../../shared/components/layout/locked-period-banner.component';
import { TableWorkHeader } from '../../../shared/components/lkps/table-work-header.component';
import { CriterionTabs } from '../../../shared/components/layout/criterion-tabs.component';
import type { CriterionTab } from '../../../shared/components/layout/criterion-tabs.component';
import { KurikulumPemetaanBar } from '../components/kurikulum-pemetaan-bar.component';
import { CplProfilLulusanMatrix } from '../components/cpl-profil-lulusan-matrix.component';

/**
 * This phase's three 2.B.* verticals are built in parallel against a leader who adds the three
 * routes and the Dosen-filter to every other kriteria-2 screen's own tab constant only once every
 * vertical lands — hardcoded here the same way `table-2a1-data-mahasiswa.screen.tsx` hardcodes its
 * own copy. Every tab is safe to list up front: all six table routes are already fixed in
 * `lkps-table-registry.ts`. No Dosen filter is needed on THIS copy — `entries.manage_all` is the
 * whole gate below, so a Dosen-only caller never reaches this screen to see it.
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
 * Tabel 2.B.2 Pemetaan CPL-PL (PRD §8.15). Gated on `entries.manage_all`, which every role holds
 * under PRD §5 D-21, and there is no per-row disabling to compute: every caller who reaches this
 * screen may toggle every cell.
 */
export async function Table2b2PemetaanCplPlScreen() {
  const user = await requireCapability('entries.manage_all');
  const period = await getActivePeriodQuery();
  if (!period) return <NoPeriodState />;

  const [tableStatus, bar, matrix] = await Promise.all([getTableStatusQuery('2.B.2'), getKurikulumPemetaanQuery(), getCplProfilLulusanMatrixQuery()]);

  const readOnly = period.status === 'locked';
  const isKaprodi = canPerform(user, 'entries.verify');
  const wouldDemoteVerified = bar?.status === 'verified' && !isKaprodi;

  return (
    <div>
      {readOnly && period.lockedAt ? <LockedPeriodBanner tsLabel={period.ts.label} lockedAt={period.lockedAt} /> : null}
      <TableWorkHeader tableCode="2.B.2" title="Pemetaan CPL dan PL" status={tableStatus?.status} previewHref="/kriteria-2/pratinjau" importKey="2b2" importDisabled={readOnly} />
      <CriterionTabs tables={KRITERIA_2_TABLES} activeCode="2.B.2" />
      {bar ? (
        <KurikulumPemetaanBar
          id={bar.id}
          status={bar.status}
          rowVersion={bar.rowVersion}
          returnNote={bar.returnNote}
          mk={bar.mk}
          pl={bar.pl}
          cpl={bar.cpl}
          cpmk={bar.cpmk}
          warningNote={bar.warningNote}
          canSubmit={canPerform(user, 'entries.manage_all')}
          readOnly={readOnly}
        />
      ) : null}
      <CplProfilLulusanMatrix rows={matrix.rows} columns={matrix.columns} mapped={matrix.mapped} wouldDemoteVerified={Boolean(wouldDemoteVerified)} readOnly={readOnly} />
    </div>
  );
}
