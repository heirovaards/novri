import { requireCapability } from '@backend/auth/require-capability';
import { canPerform } from '@shared/permissions/can-perform';
import type { ScreenProps } from '@shared/types/screen-props.type';
import type { ListFilters } from '@shared/types/list-filters.type';
import type { EntryStatus } from '@shared/types/entry-status.type';
import { getActivePeriodQuery } from '@backend/features/period/queries/get-active-period.query';
import { getTableStatusQuery } from '@backend/features/period/queries/get-table-status.query';
import { listUnitSpmiQuery } from '@backend/features/kriteria-1/queries/list-unit-spmi.query';
import { getUnitSpmiQuery } from '@backend/features/kriteria-1/queries/get-unit-spmi.query';
import { getEntryHistoryQuery } from '@backend/features/audit/queries/get-entry-history.query';
import type { EntryHistoryRow } from '@backend/features/audit/queries/get-entry-history.query';
import { NoPeriodState } from '../../../shared/components/layout/no-period-state.component';
import { LockedPeriodBanner } from '../../../shared/components/layout/locked-period-banner.component';
import { UnitSpmiPanel } from '../components/unit-spmi-panel.component';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const PAGE_SIZES = [25, 50, 100] as const;

function one(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

/**
 * `src/backend/shared/parse-list-filters.ts` builds the same `ListFilters` shape, but it is not a
 * `*.query`/`*.action`/`auth` file, so `check:conventions`' import-boundary rule refuses it from a
 * frontend screen — this mirrors its defaulting logic locally instead, the way
 * `verification-queue.screen.tsx` does for its own (differently-shaped) filters.
 */
function parseFilters(params: Record<string, string | string[] | undefined>): ListFilters {
  const page = Number(one(params.page));
  const pageSize = Number(one(params.pageSize));
  return {
    q: one(params.q),
    status: one(params.status) as EntryStatus | undefined,
    yearId: one(params.yearId),
    page: Number.isInteger(page) && page > 0 ? page : 1,
    pageSize: (PAGE_SIZES as readonly number[]).includes(pageSize) ? (pageSize as (typeof PAGE_SIZES)[number]) : 25,
    entri: one(params.entri),
  };
}

/** Who returned the entry and when. The row stores only the note; the actor is in the audit trail. */
function findReturnEvent(history: EntryHistoryRow[]): { by: string; at: Date } | null {
  const event = history.find((row) => row.action === 'return');
  if (!event) return null;
  return { by: event.actorName ?? 'Kaprodi', at: event.at };
}

/**
 * Tabel 1.B Unit SPMI dan SDM (PRD §8.10). `?entri=<id>` / `?entri=baru` addresses the sheet and
 * `?riwayat=spmi_unit:<id>` the history drawer, both surviving a refresh; `q`/`page`/`pageSize`
 * drive `listUnitSpmiQuery`'s server-side search and pagination (TRD §9.2's "standard recipe").
 *
 * Only `entries.manage_all` (Kaprodi, Admin Prodi) reaches this page (TRD §8's routing table):
 * `spmi_unit` is `ownerMode: 'prodi'`, so a DTPR's `entries.manage_own` could never write a row
 * here even if the route let them in.
 */
export async function Table1bUnitSpmiScreen({ searchParams }: ScreenProps) {
  const user = await requireCapability('entries.manage_all');
  const period = await getActivePeriodQuery();

  if (!period) return <NoPeriodState />;

  const params = await searchParams;
  const filters = parseFilters(params);
  const [riwayatEntityType, riwayatId] = (one(params.riwayat) ?? '').split(':');

  const [{ rows, total, countsByStatus }, tableStatus, history] = await Promise.all([
    listUnitSpmiQuery(filters),
    getTableStatusQuery('1.B'),
    riwayatEntityType && riwayatId && UUID.test(riwayatId) ? getEntryHistoryQuery(riwayatEntityType, riwayatId) : Promise.resolve(null),
  ]);

  const openRecord = filters.entri === 'baru' ? 'baru' : filters.entri && UUID.test(filters.entri) ? await getUnitSpmiQuery(filters.entri) : null;

  const readOnly = period.status === 'locked';
  const isKaprodi = canPerform(user, 'entries.verify');
  const recordReturn = openRecord && openRecord !== 'baru' && openRecord.status === 'returned' ? findReturnEvent(await getEntryHistoryQuery('spmi_unit', openRecord.id)) : null;

  return (
    <div>
      {readOnly && period.lockedAt ? <LockedPeriodBanner tsLabel={period.ts.label} lockedAt={period.lockedAt} /> : null}
      <UnitSpmiPanel
        rows={rows}
        total={total}
        countsByStatus={countsByStatus}
        tableStatus={tableStatus?.status}
        openRecord={openRecord}
        isKaprodi={isKaprodi}
        readOnly={readOnly}
        returnedBy={recordReturn?.by ?? null}
        returnedAt={recordReturn?.at ?? null}
        historyEntries={riwayatEntityType === 'spmi_unit' ? history : null}
      />
    </div>
  );
}
