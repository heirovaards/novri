import { requireCapability } from '@backend/auth/require-capability';
import { canPerform } from '@shared/permissions/can-perform';
import type { ScreenProps } from '@shared/types/screen-props.type';
import type { FileRef } from '@shared/types/file-ref.type';
import { getActivePeriodQuery } from '@backend/features/period/queries/get-active-period.query';
import { getTableStatusQuery } from '@backend/features/period/queries/get-table-status.query';
import { listDataLulusanQuery } from '@backend/features/kriteria-2/queries/list-data-lulusan.query';
import { listEntryEvidenceQuery } from '@backend/features/evidence/queries/list-entry-evidence.query';
import { getEntryHistoryQuery } from '@backend/features/audit/queries/get-entry-history.query';
import type { EntryHistoryRow } from '@backend/features/audit/queries/get-entry-history.query';
import { NoPeriodState } from '../../../shared/components/layout/no-period-state.component';
import { LockedPeriodBanner } from '../../../shared/components/layout/locked-period-banner.component';
import { TableWorkHeader } from '../../../shared/components/lkps/table-work-header.component';
import { TableImportButton } from '../../import/components/table-import-button.component';
import { CriterionTabs } from '../../../shared/components/layout/criterion-tabs.component';
import type { CriterionTab } from '../../../shared/components/layout/criterion-tabs.component';
import { DataLulusanForm } from '../components/data-lulusan-form.component';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * This phase's four item-2 verticals are built in parallel against a leader who reconciles the
 * real `nav-items.ts`/`appRoutes` and `KRITERIA_2_TABLES` tabs across all of them once every
 * vertical lands, so no two parallel builders may edit that shared file — hardcoded here the
 * same way `table-2a1-data-mahasiswa.screen.tsx` hardcodes its own copy for the Phase 10/11
 * parallel build.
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

function one(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

/** Who returned the entry and when. The row stores only the note; the actor is in the audit trail. */
function findReturnEvent(history: EntryHistoryRow[]): { by: string; at: Date } | null {
  const event = history.find((row) => row.action === 'return');
  if (!event) return null;
  return { by: event.actorName ?? 'Kaprodi', at: event.at };
}

/**
 * Tabel 2.B.4–2.B.5 Data Lulusan (PRD §8.17). `?tahun=<academicYearId>` addresses the selected
 * year card (defaulting to TS) and `?riwayat=lulusan:<id>` the history drawer, both surviving a
 * refresh — the same `?tahun=` convention `table-2a1-data-mahasiswa.screen.tsx` uses.
 *
 * Every role reaches this page under PRD §5 D-21, which granted `entries.manage_all` to all
 * five roles; `lulusan` is `ownerMode: 'prodi'`, so there is no personal owner to narrow by.
 */
export async function Table2b42b5DataLulusanScreen({ searchParams }: ScreenProps) {
  const user = await requireCapability('entries.manage_all');
  const period = await getActivePeriodQuery();

  if (!period) return <NoPeriodState />;

  const params = await searchParams;
  const [riwayatEntityType, riwayatId] = (one(params.riwayat) ?? '').split(':');

  const cards = await listDataLulusanQuery();
  const requestedYearId = one(params.tahun);
  const selectedYearId = cards.some((card) => card.year.id === requestedYearId) ? requestedYearId! : period.ts.id;
  const selectedEntry = cards.find((card) => card.year.id === selectedYearId)?.entry ?? null;

  const [tableStatus, history, returnHistory, bukti] = await Promise.all([
    getTableStatusQuery('2.B.4'),
    riwayatEntityType && riwayatId && UUID.test(riwayatId) ? getEntryHistoryQuery(riwayatEntityType, riwayatId) : Promise.resolve(null),
    selectedEntry && selectedEntry.status === 'returned' ? getEntryHistoryQuery('lulusan', selectedEntry.id) : Promise.resolve(null),
    selectedEntry ? listEntryEvidenceQuery('lulusan', selectedEntry.id) : Promise.resolve<FileRef[]>([]),
  ]);

  const readOnly = period.status === 'locked';
  const isKaprodi = canPerform(user, 'entries.verify');
  const recordReturn = returnHistory ? findReturnEvent(returnHistory) : null;

  return (
    <div>
      {readOnly && period.lockedAt ? <LockedPeriodBanner tsLabel={period.ts.label} lockedAt={period.lockedAt} /> : null}
      <TableWorkHeader tableCode="2.B.4–2.B.5" title="Data Lulusan" status={tableStatus?.status} previewHref="/kriteria-2/pratinjau" importKey="2b4" importDisabled={readOnly} />
      <div className="flex justify-end pb-4">
        <TableImportButton importKey="2b5" disabled={readOnly} label="Impor Excel (2.B.5)" />
      </div>
      <CriterionTabs tables={KRITERIA_2_TABLES} activeCode="2.B.4–2.B.5" />
      <DataLulusanForm
        cards={cards}
        selectedYearId={selectedYearId}
        bukti={bukti}
        isKaprodi={isKaprodi}
        readOnly={readOnly}
        returnedBy={recordReturn?.by ?? null}
        returnedAt={recordReturn?.at ?? null}
        historyEntries={riwayatEntityType === 'lulusan' ? history : null}
      />
    </div>
  );
}
