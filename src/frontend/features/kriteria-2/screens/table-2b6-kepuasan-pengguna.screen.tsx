import { requireCapability } from '@backend/auth/require-capability';
import { canPerform } from '@shared/permissions/can-perform';
import type { ScreenProps } from '@shared/types/screen-props.type';
import type { FileRef } from '@shared/types/file-ref.type';
import { getActivePeriodQuery } from '@backend/features/period/queries/get-active-period.query';
import { getTableStatusQuery } from '@backend/features/period/queries/get-table-status.query';
import { getKepuasanPenggunaQuery } from '@backend/features/kriteria-2/queries/get-kepuasan-pengguna.query';
import { listEntryEvidenceQuery } from '@backend/features/evidence/queries/list-entry-evidence.query';
import { getEntryHistoryQuery } from '@backend/features/audit/queries/get-entry-history.query';
import type { EntryHistoryRow } from '@backend/features/audit/queries/get-entry-history.query';
import { NoPeriodState } from '../../../shared/components/layout/no-period-state.component';
import { LockedPeriodBanner } from '../../../shared/components/layout/locked-period-banner.component';
import { TableWorkHeader } from '../../../shared/components/lkps/table-work-header.component';
import { CriterionTabs } from '../../../shared/components/layout/criterion-tabs.component';
import type { CriterionTab } from '../../../shared/components/layout/criterion-tabs.component';
import { KepuasanPenggunaForm } from '../components/kepuasan-pengguna-form.component';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * This phase's four Criterion 2 verticals are built in parallel against a leader who adds the
 * real hrefs to `nav-items.ts`/`planned-pages.ts` and extends every kriteria-2 screen's own copy
 * of this array once every vertical lands, so no two parallel builders may edit a shared file —
 * hardcoded here the same way `table-2a1-data-mahasiswa.screen.tsx` hardcodes its own copy for
 * Phase 09's parallel build. This copy lists what exists today plus this vertical's own tab; the
 * leader reconciles all four once 2.B.4/2.B.5, 2.C and 2.D land too.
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
 * Tabel 2.B.6 Kepuasan Pengguna Lulusan (PRD §8.18). Type S anchored to TS, so unlike
 * `Table2a1DataMahasiswaScreen` there is no `?tahun=` year switcher — only the history drawer
 * (`?riwayat=kepuasan_survey:<id>`) survives a refresh.
 *
 * Every role reaches this page under PRD §5 D-21, which granted `entries.manage_all` to all
 * five roles; `kepuasan_survey` is `ownerMode: 'prodi'`, so there is no personal owner to narrow by.
 */
export async function Table2b6KepuasanPenggunaScreen({ searchParams }: ScreenProps) {
  const user = await requireCapability('entries.manage_all');
  const period = await getActivePeriodQuery();

  if (!period) return <NoPeriodState />;

  const params = await searchParams;
  const [riwayatEntityType, riwayatId] = (one(params.riwayat) ?? '').split(':');

  const record = await getKepuasanPenggunaQuery();

  const [tableStatus, history, returnHistory, bukti] = await Promise.all([
    getTableStatusQuery('2.B.6'),
    riwayatEntityType && riwayatId && UUID.test(riwayatId) ? getEntryHistoryQuery(riwayatEntityType, riwayatId) : Promise.resolve(null),
    record && record.status === 'returned' ? getEntryHistoryQuery('kepuasan_survey', record.id) : Promise.resolve(null),
    record ? listEntryEvidenceQuery('kepuasan_survey', record.id) : Promise.resolve<FileRef[]>([]),
  ]);

  const readOnly = period.status === 'locked';
  const isKaprodi = canPerform(user, 'entries.verify');
  const recordReturn = returnHistory ? findReturnEvent(returnHistory) : null;

  return (
    <div>
      {readOnly && period.lockedAt ? <LockedPeriodBanner tsLabel={period.ts.label} lockedAt={period.lockedAt} /> : null}
      <TableWorkHeader tableCode="2.B.6" title="Kepuasan Pengguna Lulusan" status={tableStatus?.status} previewHref="/kriteria-2/pratinjau" importKey="2b6" importDisabled={readOnly} />
      <CriterionTabs tables={KRITERIA_2_TABLES} activeCode="2.B.6" />
      <KepuasanPenggunaForm
        record={record}
        bukti={bukti}
        isKaprodi={isKaprodi}
        readOnly={readOnly}
        returnedBy={recordReturn?.by ?? null}
        returnedAt={recordReturn?.at ?? null}
        historyEntries={riwayatEntityType === 'kepuasan_survey' ? history : null}
      />
    </div>
  );
}
