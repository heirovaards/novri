import { requireCapability } from '@backend/auth/require-capability';
import { canPerform } from '@shared/permissions/can-perform';
import { getActivePeriodQuery } from '@backend/features/period/queries/get-active-period.query';
import { getTableStatusQuery } from '@backend/features/period/queries/get-table-status.query';
import { getKurikulumPemetaanQuery } from '@backend/features/kriteria-2/queries/get-kurikulum-pemetaan.query';
import { getIsiPembelajaranMatrixQuery } from '@backend/features/kriteria-2/queries/get-isi-pembelajaran-matrix.query';
import { NoPeriodState } from '../../../shared/components/layout/no-period-state.component';
import { LockedPeriodBanner } from '../../../shared/components/layout/locked-period-banner.component';
import { TableWorkHeader } from '../../../shared/components/lkps/table-work-header.component';
import { CriterionTabs } from '../../../shared/components/layout/criterion-tabs.component';
import type { CriterionTab } from '../../../shared/components/layout/criterion-tabs.component';
import { KurikulumPemetaanBar } from '../components/kurikulum-pemetaan-bar.component';
import { IsiPembelajaranMatrix } from '../components/isi-pembelajaran-matrix.component';

/**
 * Every 2.A/2.B screen hardcodes its own copy of this list (phase 09's precedent, carried into
 * phase 10 by all three parallel item-2 thinkers) — `CriterionTabs` takes a plain array with no
 * capability filtering of its own. 2.B.2 is `entries.manage_all`-only (PRD §8.16): a Dosen-only
 * caller never sees its tab, even though they can reach this one.
 */
const ALL_KRITERIA_2_TABLES: CriterionTab[] = [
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
 * Tabel 2.B.1 Isi Pembelajaran (PRD §8.14), the first of the three "type M" curriculum-mapping
 * tables sharing one "Pemetaan Kurikulum" workflow record (PRD §7.2 rule 6).
 *
 * `curriculum.edit_own` is held by exactly kaprodi/admin_prodi/dosen (TRD §13.2), the same three
 * roles this table must reach, so one `requireCapability` call covers all of them — identical in
 * shape to `table-1a4-ewmp.screen.tsx`'s `entries.manage_own` gate. `canPerform(user,
 * 'entries.manage_all')` then decides, inside the matrix query, which rows a Dosen may edit.
 */
export async function Table2b1IsiPembelajaranScreen() {
  const user = await requireCapability('curriculum.edit_own');
  const period = await getActivePeriodQuery();

  if (!period) return <NoPeriodState />;

  const canEditAll = canPerform(user, 'entries.manage_all');
  const isKaprodi = canPerform(user, 'entries.verify');
  const readOnly = period.status === 'locked';

  const [tableStatus, bar, matrix] = await Promise.all([getTableStatusQuery('2.B.1'), getKurikulumPemetaanQuery(), getIsiPembelajaranMatrixQuery()]);

  const tables = canEditAll ? ALL_KRITERIA_2_TABLES : ALL_KRITERIA_2_TABLES.filter((table) => table.code !== '2.B.2');

  return (
    <div>
      {readOnly && period.lockedAt ? <LockedPeriodBanner tsLabel={period.ts.label} lockedAt={period.lockedAt} /> : null}
      <TableWorkHeader tableCode="2.B.1" title="Isi Pembelajaran" status={tableStatus?.status} previewHref="/kriteria-2/pratinjau" />
      <CriterionTabs tables={tables} activeCode="2.B.1" />
      {bar ? (
        <div className="mb-4">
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
            canSubmit={canEditAll}
            readOnly={readOnly}
          />
        </div>
      ) : null}
      <IsiPembelajaranMatrix data={matrix} status={bar?.status ?? 'draft'} isKaprodi={isKaprodi} readOnly={readOnly} />
    </div>
  );
}
