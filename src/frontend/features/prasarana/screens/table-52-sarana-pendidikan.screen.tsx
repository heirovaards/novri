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
 * This phase's three Kriteria 5 routes, hardcoded per screen like every other criterion's own
 * tabs array. Unfiltered here: none of 5.1/5.2/Pratinjau is DTPR-reachable (PRD §8.35: all three
 * owned by Prodi), so every caller who reaches this screen at all may also see the other two.
 */
const KRITERIA_5_TABLES: CriterionTab[] = [
  { code: '5.1', href: '/kriteria-5/tata-kelola' },
  { code: '5.2', href: '/kriteria-5/sarana-pendidikan' },
  { code: 'Pratinjau', href: '/kriteria-5/pratinjau' },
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
 * Tabel 5.2 Sarana dan Prasarana Pendidikan (PRD §8.33) — the shared `prasarana` row filtered to
 * "Pendidikan" ticked, same shape as `table-4a1-sarana-pkm.screen.tsx`. `prasarana.ownerMode` is
 * `'prodi'`, so this screen is reachable only by `entries.manage_all` — no owner picker, no
 * `canPickDosen`/`fixedDosen`. `?entri=<id>` / `?entri=baru` addresses the sheet and
 * `?riwayat=prasarana:<id>` the history drawer, both surviving a refresh.
 */
export async function Table52SaranaPendidikanScreen({ searchParams }: ScreenProps) {
  const user = await requireCapability('entries.manage_all');
  const period = await getActivePeriodQuery();

  if (!period) return <NoPeriodState />;

  const params = await searchParams;
  const entri = one(params.entri);
  const [riwayatEntityType, riwayatId] = (one(params.riwayat) ?? '').split(':');

  const [rows, tableStatus, history] = await Promise.all([
    listPrasaranaByUsageQuery('pendidikan'),
    getTableStatusQuery('5.2'),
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
        usage="pendidikan"
        rows={rows}
        tableStatus={tableStatus?.status}
        openRecord={openRecord}
        openRecordBukti={openRecordBukti}
        isKaprodi={isKaprodi}
        readOnly={readOnly}
        returnedBy={recordReturn?.by ?? null}
        returnedAt={recordReturn?.at ?? null}
        historyEntries={riwayatEntityType === 'prasarana' ? history : null}
        tabs={KRITERIA_5_TABLES}
      />
    </div>
  );
}
