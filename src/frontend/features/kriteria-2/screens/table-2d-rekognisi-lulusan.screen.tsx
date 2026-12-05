import { requireCapability } from '@backend/auth/require-capability';
import { canPerform } from '@shared/permissions/can-perform';
import type { ScreenProps } from '@shared/types/screen-props.type';
import { getActivePeriodQuery } from '@backend/features/period/queries/get-active-period.query';
import { getTableStatusQuery } from '@backend/features/period/queries/get-table-status.query';
import { listRekognisiLulusanQuery } from '@backend/features/kriteria-2/queries/list-rekognisi-lulusan.query';
import { getRekognisiLulusanQuery } from '@backend/features/kriteria-2/queries/get-rekognisi-lulusan.query';
import { listRefOptionsForFormQuery } from '@backend/features/master/queries/list-ref-options-for-form.query';
import { getEntryHistoryQuery } from '@backend/features/audit/queries/get-entry-history.query';
import type { EntryHistoryRow } from '@backend/features/audit/queries/get-entry-history.query';
import { NoPeriodState } from '../../../shared/components/layout/no-period-state.component';
import { LockedPeriodBanner } from '../../../shared/components/layout/locked-period-banner.component';
import { RekognisiLulusanPanel } from '../components/rekognisi-lulusan-panel.component';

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
 * Tabel 2.D Rekognisi dan Apresiasi Kompetensi Lulusan (PRD §8.20). `?entri=<id>` / `?entri=baru`
 * addresses the sheet and `?riwayat=rekognisi:<id>` the history drawer, both surviving a refresh.
 *
 * Only `entries.manage_all` (Kaprodi, Admin Prodi) reaches this page: `rekognisi`'s `ownerMode`
 * is `'prodi'`, so a DTPR's `entries.manage_own` could never write a row here even if the route
 * let them in.
 */
export async function Table2dRekognisiLulusanScreen({ searchParams }: ScreenProps) {
  const user = await requireCapability('entries.manage_all');
  const period = await getActivePeriodQuery();

  if (!period) return <NoPeriodState />;

  const params = await searchParams;
  const entri = one(params.entri);
  const [riwayatEntityType, riwayatId] = (one(params.riwayat) ?? '').split(':');

  const [rows, tableStatus, sumberRekognisiOptions, history] = await Promise.all([
    listRekognisiLulusanQuery(),
    getTableStatusQuery('2.D'),
    listRefOptionsForFormQuery('sumber_rekognisi'),
    riwayatEntityType && riwayatId && UUID.test(riwayatId) ? getEntryHistoryQuery(riwayatEntityType, riwayatId) : Promise.resolve(null),
  ]);

  const openRecord = entri === 'baru' ? 'baru' : entri && UUID.test(entri) ? await getRekognisiLulusanQuery(entri) : null;

  const readOnly = period.status === 'locked';
  const isKaprodi = canPerform(user, 'entries.verify');
  const recordReturn = openRecord && openRecord !== 'baru' && openRecord.status === 'returned' ? findReturnEvent(await getEntryHistoryQuery('rekognisi', openRecord.id)) : null;

  return (
    <div>
      {readOnly && period.lockedAt ? <LockedPeriodBanner tsLabel={period.ts.label} lockedAt={period.lockedAt} /> : null}
      <RekognisiLulusanPanel
        rows={rows}
        tableStatus={tableStatus?.status}
        openRecord={openRecord}
        sumberRekognisiOptions={sumberRekognisiOptions}
        years={[period.ts2, period.ts1, period.ts]}
        isKaprodi={isKaprodi}
        readOnly={readOnly}
        returnedBy={recordReturn?.by ?? null}
        returnedAt={recordReturn?.at ?? null}
        historyEntries={riwayatEntityType === 'rekognisi' ? history : null}
      />
    </div>
  );
}
