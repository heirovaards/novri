import { requireCapability } from '@backend/auth/require-capability';
import { canPerform } from '@shared/permissions/can-perform';
import { getActivePeriodQuery } from '@backend/features/period/queries/get-active-period.query';
import { getTableStatusQuery } from '@backend/features/period/queries/get-table-status.query';
import { getKurikulumPemetaanQuery } from '@backend/features/kriteria-2/queries/get-kurikulum-pemetaan.query';
import { getPetaPemenuhanCplQuery } from '@backend/features/kriteria-2/queries/get-peta-pemenuhan-cpl.query';
import { NoPeriodState } from '../../../shared/components/layout/no-period-state.component';
import { LockedPeriodBanner } from '../../../shared/components/layout/locked-period-banner.component';
import { TableWorkHeader } from '../../../shared/components/lkps/table-work-header.component';
import { CriterionTabs } from '../../../shared/components/layout/criterion-tabs.component';
import type { CriterionTab } from '../../../shared/components/layout/criterion-tabs.component';
import { KurikulumPemetaanBar } from '../components/kurikulum-pemetaan-bar.component';
import { PetaPemenuhanCplEditor } from '../components/peta-pemenuhan-cpl-editor.component';

/**
 * This phase's three 2.B.* verticals are built in parallel against a leader who adds the real
 * KRITERIA_2_TABLES change to the other five kriteria-2 screens only once every vertical lands —
 * hardcoded here the same way phase 09's `table-2a1-data-mahasiswa.screen.tsx` hardcodes its own
 * copy. Routes are already fixed in `lkps-table-registry.ts`. '2.B.2' is dropped for a caller
 * without `entries.manage_all`: it is Prodi-only and hidden from a Dosen-only user (PRD §8.16's
 * Expectation).
 */
function kriteria2Tables(canManageAll: boolean): CriterionTab[] {
  const tables: CriterionTab[] = [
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
  return canManageAll ? tables : tables.filter((table) => table.code !== '2.B.2');
}

/**
 * Tabel 2.B.3 Peta Pemenuhan CPL (PRD §8.16). Reachable by every role holding `curriculum.edit_own`
 * (Kaprodi, Admin Prodi, Dosen) — the same EWMP-precedent shape `table-1a4-ewmp.screen.tsx` uses
 * for `entries.manage_own`, since this one capability already covers every role that may reach
 * 2.B.1/2.B.3. `canPerform(user, 'entries.manage_all')` decides the bar's "Ajukan Pemetaan"
 * visibility and each option's edit permission inside the editor, exactly as the PRD's design
 * decisions fix.
 */
export async function Table2b3PetaPemenuhanCplScreen() {
  const user = await requireCapability('curriculum.edit_own');
  const period = await getActivePeriodQuery();

  if (!period) return <NoPeriodState />;

  const [tableStatus, bar, editorData] = await Promise.all([getTableStatusQuery('2.B.3'), getKurikulumPemetaanQuery(), getPetaPemenuhanCplQuery()]);
  if (!bar) return <NoPeriodState />;

  const canManageAll = canPerform(user, 'entries.manage_all');
  const isKaprodi = canPerform(user, 'entries.verify');
  const readOnly = period.status === 'locked';

  return (
    <div>
      {readOnly && period.lockedAt ? <LockedPeriodBanner tsLabel={period.ts.label} lockedAt={period.lockedAt} /> : null}
      <TableWorkHeader tableCode="2.B.3" title="Peta Pemenuhan CPL" status={tableStatus?.status} previewHref="/kriteria-2/pratinjau" />
      <CriterionTabs tables={kriteria2Tables(canManageAll)} activeCode="2.B.3" />
      <div className="flex flex-col gap-4">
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
          canSubmit={canManageAll}
          readOnly={readOnly}
        />
        <PetaPemenuhanCplEditor data={editorData} mappingStatus={bar.status} isKaprodi={isKaprodi} readOnly={readOnly} />
      </div>
    </div>
  );
}
