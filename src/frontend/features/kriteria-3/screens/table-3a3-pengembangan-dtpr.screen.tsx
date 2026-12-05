import { requireCapability } from '@backend/auth/require-capability';
import { canPerform } from '@shared/permissions/can-perform';
import type { ScreenProps } from '@shared/types/screen-props.type';
import { getActivePeriodQuery } from '@backend/features/period/queries/get-active-period.query';
import { getTableStatusQuery } from '@backend/features/period/queries/get-table-status.query';
import { listPengembanganDtprQuery } from '@backend/features/kriteria-3/queries/list-pengembangan-dtpr.query';
import { getPengembanganDtprQuery } from '@backend/features/kriteria-3/queries/get-pengembangan-dtpr.query';
import { getOwnDosenQuery } from '@backend/features/kriteria-1/queries/get-own-dosen.query';
import { listRefOptionsForFormQuery } from '@backend/features/master/queries/list-ref-options-for-form.query';
import { listEntryEvidenceQuery } from '@backend/features/evidence/queries/list-entry-evidence.query';
import { getEntryHistoryQuery } from '@backend/features/audit/queries/get-entry-history.query';
import type { EntryHistoryRow } from '@backend/features/audit/queries/get-entry-history.query';
import { NoPeriodState } from '../../../shared/components/layout/no-period-state.component';
import { LockedPeriodBanner } from '../../../shared/components/layout/locked-period-banner.component';
import type { CriterionTab } from '../../../shared/components/layout/criterion-tabs.component';
import { PengembanganDtprPanel } from '../components/pengembangan-dtpr-panel.component';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * This phase's seven Kriteria 3 routes, hardcoded per screen like `table-3a2-penelitian.screen
 * .tsx`'s own `kriteria3Tables` — the four parallel item-2 thinkers each own a different screen
 * file, so no shared constant may be edited by more than one of them at once. Filtered per PRD's
 * D-18 decision: a DTPR (not `entries.manage_all`) never sees 3.A.1 (Prodi-only) or Pratinjau.
 */
function kriteria3Tables(canManageAll: boolean): CriterionTab[] {
  const all: CriterionTab[] = [
    { code: '3.A.1', href: '/kriteria-3/sarana-penelitian' },
    { code: '3.A.2', href: '/kriteria-3/penelitian' },
    { code: '3.A.3', href: '/kriteria-3/pengembangan-dtpr' },
    { code: '3.C.1', href: '/kriteria-3/kerjasama-penelitian' },
    { code: '3.C.2', href: '/kriteria-3/publikasi' },
    { code: '3.C.3', href: '/kriteria-3/hki-penelitian' },
    { code: 'Pratinjau', href: '/kriteria-3/pratinjau' },
  ];
  return canManageAll ? all : all.filter((tab) => tab.code !== '3.A.1' && tab.code !== 'Pratinjau');
}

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
 * Tabel 3.A.3 Pengembangan DTPR di Bidang Penelitian (PRD §8.23). `?entri=<id>` / `?entri=baru`
 * addresses the sheet and `?riwayat=pengembangan_dtpr:<id>` the history drawer, both surviving a
 * refresh.
 *
 * Reachable by every role holding `entries.manage_own` (Kaprodi, Admin Prodi, DTPR) —
 * `pengembangan_dtpr.ownerMode` is `'dosen'`, the same real case `Table1a4EwmpScreen` exists for.
 * `canManageAll` decides whether the form offers the full DTPR picker or fixes it to the caller's
 * own Dosen (`getOwnDosenQuery`), per PRD §8.23: "DTPR users: fixed to themselves" — the real
 * authorisation still lives server-side in `assertEntryAccess`/`buildOwnershipFilter`.
 */
export async function Table3a3PengembanganDtprScreen({ searchParams }: ScreenProps) {
  const user = await requireCapability('entries.manage_own');
  const period = await getActivePeriodQuery();

  if (!period) return <NoPeriodState />;

  const params = await searchParams;
  const entri = one(params.entri);
  const [riwayatEntityType, riwayatId] = (one(params.riwayat) ?? '').split(':');

  const canManageAll = canPerform(user, 'entries.manage_all');

  const [rows, tableStatus, history, fixedDosen] = await Promise.all([
    listPengembanganDtprQuery(),
    getTableStatusQuery('3.A.3'),
    riwayatEntityType && riwayatId && UUID.test(riwayatId) ? getEntryHistoryQuery(riwayatEntityType, riwayatId) : Promise.resolve(null),
    canManageAll ? Promise.resolve(null) : getOwnDosenQuery(),
  ]);

  const openRecord = entri === 'baru' ? 'baru' : entri && UUID.test(entri) ? await getPengembanganDtprQuery(entri) : null;
  const [openRecordBukti, jenisOptions] = await Promise.all([
    openRecord && openRecord !== 'baru' ? listEntryEvidenceQuery('pengembangan_dtpr', openRecord.id) : Promise.resolve([]),
    listRefOptionsForFormQuery('jenis_pengembangan_dtpr', openRecord && openRecord !== 'baru' && openRecord.jenisId ? [openRecord.jenisId] : []),
  ]);

  const readOnly = period.status === 'locked';
  const isKaprodi = canPerform(user, 'entries.verify');
  const recordReturn = openRecord && openRecord !== 'baru' && openRecord.status === 'returned' ? findReturnEvent(await getEntryHistoryQuery('pengembangan_dtpr', openRecord.id)) : null;

  return (
    <div>
      {readOnly && period.lockedAt ? <LockedPeriodBanner tsLabel={period.ts.label} lockedAt={period.lockedAt} /> : null}
      <PengembanganDtprPanel
        rows={rows}
        tableStatus={tableStatus?.status}
        openRecord={openRecord}
        openRecordBukti={openRecordBukti}
        years={[period.ts2, period.ts1, period.ts]}
        jenisOptions={jenisOptions}
        canPickDosen={canManageAll}
        fixedDosen={fixedDosen}
        isKaprodi={isKaprodi}
        readOnly={readOnly}
        returnedBy={recordReturn?.by ?? null}
        returnedAt={recordReturn?.at ?? null}
        historyEntries={riwayatEntityType === 'pengembangan_dtpr' ? history : null}
        tabs={kriteria3Tables(canManageAll)}
      />
    </div>
  );
}
