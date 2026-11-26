import { requireCapability } from '@backend/auth/require-capability';
import { canPerform } from '@shared/permissions/can-perform';
import type { ScreenProps } from '@shared/types/screen-props.type';
import { getActivePeriodQuery } from '@backend/features/period/queries/get-active-period.query';
import { getTableStatusQuery } from '@backend/features/period/queries/get-table-status.query';
import { listEwmpQuery } from '@backend/features/kriteria-1/queries/list-ewmp.query';
import { getEwmpQuery } from '@backend/features/kriteria-1/queries/get-ewmp.query';
import { getOwnDosenQuery } from '@backend/features/kriteria-1/queries/get-own-dosen.query';
import { listEntryEvidenceQuery } from '@backend/features/evidence/queries/list-entry-evidence.query';
import { getEntryHistoryQuery } from '@backend/features/audit/queries/get-entry-history.query';
import type { EntryHistoryRow } from '@backend/features/audit/queries/get-entry-history.query';
import { NoPeriodState } from '../../../shared/components/layout/no-period-state.component';
import { LockedPeriodBanner } from '../../../shared/components/layout/locked-period-banner.component';
import { EwmpPanel } from '../components/ewmp-panel.component';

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
 * Tabel 1.A.4 Rata-rata Beban DTPR per semester (EWMP) pada TS (PRD §8.8). `?entri=<id>` /
 * `?entri=baru` addresses the sheet and `?riwayat=ewmp:<id>` the history drawer, both surviving a
 * refresh.
 *
 * Reachable by every role holding `entries.manage_own` (Kaprodi, Admin Prodi, DTPR), unlike every
 * other Kriteria 1 table (all prodi-owned, reachable only by `entries.manage_all`) — `ewmp.ownerMode`
 * is `'dosen'`. `canPickDosen` (= `entries.manage_all`) decides whether the form offers the full
 * DTPR picker or fixes the Dosen field to the caller's own (`getOwnDosenQuery`), per PRD §8.8:
 * "DTPR users: fixed to themselves". The real authorisation still lives server-side in
 * `assertEntryAccess`/`buildOwnershipFilter`; this only decides what the UI shows.
 */
export async function Table1a4EwmpScreen({ searchParams }: ScreenProps) {
  const user = await requireCapability('entries.manage_own');
  const period = await getActivePeriodQuery();

  if (!period) return <NoPeriodState />;

  const params = await searchParams;
  const entri = one(params.entri);
  const [riwayatEntityType, riwayatId] = (one(params.riwayat) ?? '').split(':');

  const canPickDosen = canPerform(user, 'entries.manage_all');

  const [rows, tableStatus, history, fixedDosen] = await Promise.all([
    listEwmpQuery(),
    getTableStatusQuery('1.A.4'),
    riwayatEntityType && riwayatId && UUID.test(riwayatId) ? getEntryHistoryQuery(riwayatEntityType, riwayatId) : Promise.resolve(null),
    canPickDosen ? Promise.resolve(null) : getOwnDosenQuery(),
  ]);

  const openRecord = entri === 'baru' ? 'baru' : entri && UUID.test(entri) ? await getEwmpQuery(entri) : null;
  const openRecordBukti = openRecord && openRecord !== 'baru' ? await listEntryEvidenceQuery('ewmp', openRecord.id) : [];

  const readOnly = period.status === 'locked';
  const isKaprodi = canPerform(user, 'entries.verify');
  const recordReturn = openRecord && openRecord !== 'baru' && openRecord.status === 'returned' ? findReturnEvent(await getEntryHistoryQuery('ewmp', openRecord.id)) : null;

  return (
    <div>
      {readOnly && period.lockedAt ? <LockedPeriodBanner tsLabel={period.ts.label} lockedAt={period.lockedAt} /> : null}
      <EwmpPanel
        rows={rows}
        tableStatus={tableStatus?.status}
        openRecord={openRecord}
        openRecordBukti={openRecordBukti}
        tsYearId={period.ts.id}
        canPickDosen={canPickDosen}
        fixedDosen={fixedDosen}
        isKaprodi={isKaprodi}
        readOnly={readOnly}
        returnedBy={recordReturn?.by ?? null}
        returnedAt={recordReturn?.at ?? null}
        historyEntries={riwayatEntityType === 'ewmp' ? history : null}
      />
    </div>
  );
}
