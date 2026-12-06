import { requireCapability } from '@backend/auth/require-capability';
import { canPerform } from '@shared/permissions/can-perform';
import type { ScreenProps } from '@shared/types/screen-props.type';
import { getActivePeriodQuery } from '@backend/features/period/queries/get-active-period.query';
import { getTableStatusQuery } from '@backend/features/period/queries/get-table-status.query';
import { listTataKelolaQuery } from '@backend/features/kriteria-5/queries/list-tata-kelola.query';
import { getTataKelolaQuery } from '@backend/features/kriteria-5/queries/get-tata-kelola.query';
import { listRefOptionsForFormQuery } from '@backend/features/master/queries/list-ref-options-for-form.query';
import { getEntryHistoryQuery } from '@backend/features/audit/queries/get-entry-history.query';
import type { EntryHistoryRow } from '@backend/features/audit/queries/get-entry-history.query';
import { NoPeriodState } from '../../../shared/components/layout/no-period-state.component';
import { LockedPeriodBanner } from '../../../shared/components/layout/locked-period-banner.component';
import { TataKelolaPanel } from '../components/tata-kelola-panel.component';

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
 * Tabel 5.1 Sistem Tata Kelola (PRD §8.32). `?entri=<id>` / `?entri=baru` addresses the sheet and
 * `?riwayat=tata_kelola:<id>` the history drawer, both surviving a refresh.
 *
 * Only `entries.manage_all` (Kaprodi, Admin Prodi) reaches this page: `tata_kelola`'s `ownerMode`
 * is `'prodi'`, so a DTPR's `entries.manage_own` could never write a row here even if the route
 * let them in — PRD §8.35 names every Kriteria 5 table's owner as Prodi.
 */
export async function Table51TataKelolaScreen({ searchParams }: ScreenProps) {
  const user = await requireCapability('entries.manage_all');
  const period = await getActivePeriodQuery();

  if (!period) return <NoPeriodState />;

  const params = await searchParams;
  const entri = one(params.entri);
  const [riwayatEntityType, riwayatId] = (one(params.riwayat) ?? '').split(':');

  const [rows, tableStatus, history] = await Promise.all([
    listTataKelolaQuery(),
    getTableStatusQuery('5.1'),
    riwayatEntityType && riwayatId && UUID.test(riwayatId) ? getEntryHistoryQuery(riwayatEntityType, riwayatId) : Promise.resolve(null),
  ]);

  const openRecord = entri === 'baru' ? 'baru' : entri && UUID.test(entri) ? await getTataKelolaQuery(entri) : null;
  const jenisOptions = await listRefOptionsForFormQuery('jenis_tata_kelola', openRecord && openRecord !== 'baru' && openRecord.jenisId ? [openRecord.jenisId] : []);

  const readOnly = period.status === 'locked';
  const isKaprodi = canPerform(user, 'entries.verify');
  const recordReturn = openRecord && openRecord !== 'baru' && openRecord.status === 'returned' ? findReturnEvent(await getEntryHistoryQuery('tata_kelola', openRecord.id)) : null;

  return (
    <div>
      {readOnly && period.lockedAt ? <LockedPeriodBanner tsLabel={period.ts.label} lockedAt={period.lockedAt} /> : null}
      <TataKelolaPanel
        rows={rows}
        tableStatus={tableStatus?.status}
        openRecord={openRecord}
        jenisOptions={jenisOptions}
        isKaprodi={isKaprodi}
        readOnly={readOnly}
        returnedBy={recordReturn?.by ?? null}
        returnedAt={recordReturn?.at ?? null}
        historyEntries={riwayatEntityType === 'tata_kelola' ? history : null}
      />
    </div>
  );
}
