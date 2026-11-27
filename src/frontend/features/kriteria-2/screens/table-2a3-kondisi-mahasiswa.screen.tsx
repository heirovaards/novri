import { requireCapability } from '@backend/auth/require-capability';
import { canPerform } from '@shared/permissions/can-perform';
import type { ScreenProps } from '@shared/types/screen-props.type';
import type { EntryHistoryRow } from '@backend/features/audit/queries/get-entry-history.query';
import { getActivePeriodQuery } from '@backend/features/period/queries/get-active-period.query';
import { getTableStatusQuery } from '@backend/features/period/queries/get-table-status.query';
import { listKondisiMahasiswaQuery } from '@backend/features/kriteria-2/queries/list-kondisi-mahasiswa.query';
import { getEntryHistoryQuery } from '@backend/features/audit/queries/get-entry-history.query';
import { NoPeriodState } from '../../../shared/components/layout/no-period-state.component';
import { LockedPeriodBanner } from '../../../shared/components/layout/locked-period-banner.component';
import { KondisiMahasiswaPanel } from '../components/kondisi-mahasiswa-panel.component';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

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
 * Tabel 2.A.3 Kondisi Jumlah Mahasiswa (PRD §8.13). `?tahun=<cohortYearId>` addresses the selected
 * cohort card and `?riwayat=mhs_kondisi:<id>` the history drawer, both surviving a refresh.
 *
 * Only `entries.manage_all` (Kaprodi, Admin Prodi) reaches this page: `mhs_kondisi` is
 * `ownerMode: 'prodi'`, so a DTPR's `entries.manage_own` could never write a row here even if the
 * route let them in.
 */
export async function Table2a3KondisiMahasiswaScreen({ searchParams }: ScreenProps) {
  const user = await requireCapability('entries.manage_all');
  const period = await getActivePeriodQuery();

  if (!period) return <NoPeriodState />;

  const params = await searchParams;
  const cards = await listKondisiMahasiswaQuery();

  const requestedYearId = one(params.tahun);
  const selectedYearId = requestedYearId && cards.some((card) => card.year.id === requestedYearId) ? requestedYearId : period.ts.id;

  const [riwayatEntityType, riwayatId] = (one(params.riwayat) ?? '').split(':');
  const tableStatus = await getTableStatusQuery('2.A.3');

  const selected = cards.find((card) => card.year.id === selectedYearId);
  const history = riwayatEntityType === 'mhs_kondisi' && riwayatId && UUID.test(riwayatId) ? await getEntryHistoryQuery('mhs_kondisi', riwayatId) : null;

  const readOnly = period.status === 'locked';
  const isKaprodi = canPerform(user, 'entries.verify');
  const recordReturn = selected?.row?.status === 'returned' ? findReturnEvent(await getEntryHistoryQuery('mhs_kondisi', selected.row.id)) : null;

  return (
    <div>
      {readOnly && period.lockedAt ? <LockedPeriodBanner tsLabel={period.ts.label} lockedAt={period.lockedAt} /> : null}
      <KondisiMahasiswaPanel
        cards={cards}
        tableStatus={tableStatus?.status}
        selectedYearId={selectedYearId}
        isKaprodi={isKaprodi}
        readOnly={readOnly}
        returnedBy={recordReturn?.by ?? null}
        returnedAt={recordReturn?.at ?? null}
        historyEntries={history}
      />
    </div>
  );
}
