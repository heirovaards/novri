import { requireCapability } from '@backend/auth/require-capability';
import { canPerform } from '@shared/permissions/can-perform';
import type { ScreenProps } from '@shared/types/screen-props.type';
import { getActivePeriodQuery } from '@backend/features/period/queries/get-active-period.query';
import { getTableStatusQuery } from '@backend/features/period/queries/get-table-status.query';
import { listKualifikasiTendikQuery } from '@backend/features/kriteria-1/queries/list-kualifikasi-tendik.query';
import { getKualifikasiTendikQuery } from '@backend/features/kriteria-1/queries/get-kualifikasi-tendik.query';
import { listRefOptionsForFormQuery } from '@backend/features/master/queries/list-ref-options-for-form.query';
import { getEntryHistoryQuery } from '@backend/features/audit/queries/get-entry-history.query';
import type { EntryHistoryRow } from '@backend/features/audit/queries/get-entry-history.query';
import { NoPeriodState } from '../../../shared/components/layout/no-period-state.component';
import { LockedPeriodBanner } from '../../../shared/components/layout/locked-period-banner.component';
import { KualifikasiTendikPanel } from '../components/kualifikasi-tendik-panel.component';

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
 * Tabel 1.A.5 Kualifikasi Tenaga Kependidikan (PRD §8.9). `?entri=<id>` / `?entri=baru` addresses
 * the sheet and `?riwayat=tendik_kualifikasi:<id>` the history drawer, both surviving a refresh.
 *
 * Only `entries.manage_all` (Kaprodi, Admin Prodi) reaches this page (TRD §8's routing table):
 * `tendik_kualifikasi` is `ownerMode: 'prodi'`, so a DTPR's `entries.manage_own` could never write
 * a row here even if the route let them in.
 *
 * Year-anchored to TS rather than period-anchored: `listKualifikasiTendikQuery` resolves the
 * active period's TS year itself, so this screen (unlike `table-1a1-pimpinan-unit.screen.tsx`)
 * never passes a year down.
 */
export async function Table1a5KualifikasiTendikScreen({ searchParams }: ScreenProps) {
  const user = await requireCapability('entries.manage_all');
  const period = await getActivePeriodQuery();

  if (!period) return <NoPeriodState />;

  const params = await searchParams;
  const entri = one(params.entri);
  const [riwayatEntityType, riwayatId] = (one(params.riwayat) ?? '').split(':');

  const [rows, tableStatus, history] = await Promise.all([
    listKualifikasiTendikQuery(),
    getTableStatusQuery('1.A.5'),
    riwayatEntityType && riwayatId && UUID.test(riwayatId) ? getEntryHistoryQuery(riwayatEntityType, riwayatId) : Promise.resolve(null),
  ]);

  const openRecord = entri === 'baru' ? 'baru' : entri && UUID.test(entri) ? await getKualifikasiTendikQuery(entri) : null;
  const jenisOptions = await listRefOptionsForFormQuery('jenis_tendik', openRecord && openRecord !== 'baru' ? [openRecord.jenisId] : []);

  const readOnly = period.status === 'locked';
  const isKaprodi = canPerform(user, 'entries.verify');
  const recordReturn =
    openRecord && openRecord !== 'baru' && openRecord.status === 'returned' ? findReturnEvent(await getEntryHistoryQuery('tendik_kualifikasi', openRecord.id)) : null;

  return (
    <div>
      {readOnly && period.lockedAt ? <LockedPeriodBanner tsLabel={period.ts.label} lockedAt={period.lockedAt} /> : null}
      <KualifikasiTendikPanel
        rows={rows}
        tableStatus={tableStatus?.status}
        openRecord={openRecord}
        jenisOptions={jenisOptions}
        isKaprodi={isKaprodi}
        readOnly={readOnly}
        returnedBy={recordReturn?.by ?? null}
        returnedAt={recordReturn?.at ?? null}
        historyEntries={riwayatEntityType === 'tendik_kualifikasi' ? history : null}
      />
    </div>
  );
}
