import { requireCapability } from '@backend/auth/require-capability';
import { canPerform } from '@shared/permissions/can-perform';
import type { ScreenProps } from '@shared/types/screen-props.type';
import { getActivePeriodQuery } from '@backend/features/period/queries/get-active-period.query';
import { getTableStatusQuery } from '@backend/features/period/queries/get-table-status.query';
import { listPrasaranaByUsageQuery } from '@backend/features/prasarana/queries/list-prasarana-by-usage.query';
import { getPrasaranaQuery } from '@backend/features/prasarana/queries/get-prasarana.query';
import { listEntryEvidenceQuery } from '@backend/features/evidence/queries/list-entry-evidence.query';
import { getEntryHistoryQuery } from '@backend/features/audit/queries/get-entry-history.query';
import type { EntryHistoryRow } from '@backend/features/audit/queries/get-entry-history.query';
import { NoPeriodState } from '../../../shared/components/layout/no-period-state.component';
import { LockedPeriodBanner } from '../../../shared/components/layout/locked-period-banner.component';
import type { CriterionTab } from '../../../shared/components/layout/criterion-tabs.component';
import { PrasaranaWorkPanel } from '../components/prasarana-work-panel.component';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * This phase's seven Kriteria 3 routes, hardcoded per screen like Kriteria 1/2's own
 * `KRITERIA_N_TABLES` precedent (`ewmp-panel.component.tsx`) — the four parallel item-2 thinkers
 * each own a different screen file, so no shared constant may be edited by more than one of them
 * at once. Unfiltered here: 3.A.1 is `entries.manage_all`-only, so every caller who reaches this
 * screen at all may also see 3.A.1 and Pratinjau in the tab strip.
 */
const KRITERIA_3_TABLES: CriterionTab[] = [
  { code: '3.A.1', href: '/kriteria-3/sarana-penelitian' },
  { code: '3.A.2', href: '/kriteria-3/penelitian' },
  { code: '3.A.3', href: '/kriteria-3/pengembangan-dtpr' },
  { code: '3.C.1', href: '/kriteria-3/kerjasama-penelitian' },
  { code: '3.C.2', href: '/kriteria-3/publikasi' },
  { code: '3.C.3', href: '/kriteria-3/hki-penelitian' },
  { code: 'Pratinjau', href: '/kriteria-3/pratinjau' },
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
 * Tabel 3.A.1 Sarana dan Prasarana Penelitian (PRD §8.21) — the shared `prasarana` row filtered to
 * "Penelitian" ticked. `prasarana.ownerMode` is `'prodi'`, so this screen (unlike every DTPR-owned
 * one in this phase) is reachable only by `entries.manage_all` — no owner picker, no
 * `canPickDosen`/`fixedDosen`. `?entri=<id>` / `?entri=baru` addresses the sheet and
 * `?riwayat=prasarana:<id>` the history drawer, both surviving a refresh.
 */
export async function Table3a1SaranaPenelitianScreen({ searchParams }: ScreenProps) {
  const user = await requireCapability('entries.manage_all');
  const period = await getActivePeriodQuery();

  if (!period) return <NoPeriodState />;

  const params = await searchParams;
  const entri = one(params.entri);
  const [riwayatEntityType, riwayatId] = (one(params.riwayat) ?? '').split(':');

  const [rows, tableStatus, history] = await Promise.all([
    listPrasaranaByUsageQuery('penelitian'),
    getTableStatusQuery('3.A.1'),
    riwayatEntityType && riwayatId && UUID.test(riwayatId) ? getEntryHistoryQuery(riwayatEntityType, riwayatId) : Promise.resolve(null),
  ]);

  const openRecord = entri === 'baru' ? 'baru' : entri && UUID.test(entri) ? await getPrasaranaQuery(entri) : null;
  const openRecordBukti = openRecord && openRecord !== 'baru' ? await listEntryEvidenceQuery('prasarana', openRecord.id) : [];

  const readOnly = period.status === 'locked';
  const isKaprodi = canPerform(user, 'entries.verify');
  const recordReturn = openRecord && openRecord !== 'baru' && openRecord.status === 'returned' ? findReturnEvent(await getEntryHistoryQuery('prasarana', openRecord.id)) : null;

  return (
    <div>
      {readOnly && period.lockedAt ? <LockedPeriodBanner tsLabel={period.ts.label} lockedAt={period.lockedAt} /> : null}
      <PrasaranaWorkPanel
        usage="penelitian"
        rows={rows}
        tableStatus={tableStatus?.status}
        openRecord={openRecord}
        openRecordBukti={openRecordBukti}
        isKaprodi={isKaprodi}
        readOnly={readOnly}
        returnedBy={recordReturn?.by ?? null}
        returnedAt={recordReturn?.at ?? null}
        historyEntries={riwayatEntityType === 'prasarana' ? history : null}
        tabs={KRITERIA_3_TABLES}
      />
    </div>
  );
}
