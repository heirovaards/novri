import { requireCapability } from '@backend/auth/require-capability';
import { canPerform } from '@shared/permissions/can-perform';
import type { ScreenProps } from '@shared/types/screen-props.type';
import { getActivePeriodQuery } from '@backend/features/period/queries/get-active-period.query';
import { getTableStatusQuery } from '@backend/features/period/queries/get-table-status.query';
import { listPublikasiQuery } from '@backend/features/kriteria-3/queries/list-publikasi.query';
import { getPublikasiQuery } from '@backend/features/kriteria-3/queries/get-publikasi.query';
import { getOwnDosenQuery } from '@backend/features/kriteria-1/queries/get-own-dosen.query';
import { listEntryEvidenceQuery } from '@backend/features/evidence/queries/list-entry-evidence.query';
import { getEntryHistoryQuery } from '@backend/features/audit/queries/get-entry-history.query';
import type { EntryHistoryRow } from '@backend/features/audit/queries/get-entry-history.query';
import { NoPeriodState } from '../../../shared/components/layout/no-period-state.component';
import { LockedPeriodBanner } from '../../../shared/components/layout/locked-period-banner.component';
import type { CriterionTab } from '../../../shared/components/layout/criterion-tabs.component';
import { PublikasiPanel } from '../components/publikasi-panel.component';

/**
 * This phase's seven Kriteria 3 routes, hardcoded per screen like Kriteria 1/2's own
 * `KRITERIA_N_TABLES` precedent (`ewmp-panel.component.tsx`) — the four parallel item-2 thinkers
 * each own a different screen file, so no shared constant may be edited by more than one of them
 * at once. 3.A.1 and Pratinjau are both `entries.manage_all`-only (D-18), so a DTPR's tab strip
 * drops both, the same filtering shape `table-2b1-isi-pembelajaran.screen.tsx` already
 * established for a Dosen-only caller.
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
 * Tabel 3.C.2 Publikasi Penelitian (PRD §8.25). `publikasi.ownerMode` is `'dosen'`, so this
 * screen is reachable by every role holding `entries.manage_own` (Kaprodi, Admin Prodi, DTPR),
 * the same reasoning `Table1a4EwmpScreen` documents. `?entri=<id>` / `?entri=baru` addresses the
 * sheet and `?riwayat=publikasi:<id>` the history drawer, both surviving a refresh.
 */
export async function Table3c2PublikasiScreen({ searchParams }: ScreenProps) {
  const user = await requireCapability('entries.manage_own');
  const period = await getActivePeriodQuery();

  if (!period) return <NoPeriodState />;

  const params = await searchParams;
  const entri = one(params.entri);
  const [riwayatEntityType, riwayatId] = (one(params.riwayat) ?? '').split(':');

  const canPickDosen = canPerform(user, 'entries.manage_all');
  const years = [period.ts2, period.ts1, period.ts];
  const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

  const [rows, tableStatus, history, fixedDosen] = await Promise.all([
    listPublikasiQuery(),
    getTableStatusQuery('3.C.2'),
    riwayatEntityType && riwayatId && uuid.test(riwayatId) ? getEntryHistoryQuery(riwayatEntityType, riwayatId) : Promise.resolve(null),
    canPickDosen ? Promise.resolve(null) : getOwnDosenQuery(),
  ]);

  const openRecord = entri === 'baru' ? 'baru' : entri && uuid.test(entri) ? await getPublikasiQuery(entri) : null;
  const openRecordBukti = openRecord && openRecord !== 'baru' ? await listEntryEvidenceQuery('publikasi', openRecord.id) : [];

  const readOnly = period.status === 'locked';
  const isKaprodi = canPerform(user, 'entries.verify');
  const recordReturn = openRecord && openRecord !== 'baru' && openRecord.status === 'returned' ? findReturnEvent(await getEntryHistoryQuery('publikasi', openRecord.id)) : null;

  const tabs = canPickDosen ? KRITERIA_3_TABLES : KRITERIA_3_TABLES.filter((table) => table.code !== '3.A.1' && table.code !== 'Pratinjau');

  return (
    <div>
      {readOnly && period.lockedAt ? <LockedPeriodBanner tsLabel={period.ts.label} lockedAt={period.lockedAt} /> : null}
      <PublikasiPanel
        rows={rows}
        tableStatus={tableStatus?.status}
        openRecord={openRecord}
        openRecordBukti={openRecordBukti}
        years={years}
        canPickDosen={canPickDosen}
        fixedDosen={fixedDosen}
        isKaprodi={isKaprodi}
        readOnly={readOnly}
        returnedBy={recordReturn?.by ?? null}
        returnedAt={recordReturn?.at ?? null}
        historyEntries={riwayatEntityType === 'publikasi' ? history : null}
        tabs={tabs}
      />
    </div>
  );
}
