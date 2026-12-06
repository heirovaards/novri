import { requireCapability } from '@backend/auth/require-capability';
import { canPerform } from '@shared/permissions/can-perform';
import type { ScreenProps } from '@shared/types/screen-props.type';
import { getActivePeriodQuery } from '@backend/features/period/queries/get-active-period.query';
import { getTableStatusQuery } from '@backend/features/period/queries/get-table-status.query';
import { listDiseminasiPkmQuery } from '@backend/features/kriteria-4/queries/list-diseminasi-pkm.query';
import { getDiseminasiPkmQuery } from '@backend/features/kriteria-4/queries/get-diseminasi-pkm.query';
import { listEntryEvidenceQuery } from '@backend/features/evidence/queries/list-entry-evidence.query';
import { getEntryHistoryQuery } from '@backend/features/audit/queries/get-entry-history.query';
import type { EntryHistoryRow } from '@backend/features/audit/queries/get-entry-history.query';
import { NoPeriodState } from '../../../shared/components/layout/no-period-state.component';
import { LockedPeriodBanner } from '../../../shared/components/layout/locked-period-banner.component';
import type { CriterionTab } from '../../../shared/components/layout/criterion-tabs.component';
import { DiseminasiPkmPanel } from '../components/diseminasi-pkm-panel.component';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * This phase's six Kriteria 4 routes, hardcoded per screen like `kriteria4Tables` in
 * `table-4a2-pkm.screen.tsx` — each item-2 thinker owns a different screen file, so no shared
 * constant may be edited by more than one of them at once. Filtered per the PRD's own design
 * decision: a DTPR (not `entries.manage_all`) never sees 4.A.1 (Prodi-only) or Pratinjau in the
 * tab strip.
 */
function kriteria4Tables(canManageAll: boolean): CriterionTab[] {
  const all: CriterionTab[] = [
    { code: '4.A.1', href: '/kriteria-4/sarana-pkm' },
    { code: '4.A.2', href: '/kriteria-4/pkm' },
    { code: '4.C.1', href: '/kriteria-4/kerjasama-pkm' },
    { code: '4.C.2', href: '/kriteria-4/diseminasi-pkm' },
    { code: '4.C.3', href: '/kriteria-4/hki-pkm' },
    { code: 'Pratinjau', href: '/kriteria-4/pratinjau' },
  ];
  return canManageAll ? all : all.filter((tab) => tab.code !== '4.A.1' && tab.code !== 'Pratinjau');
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
 * Tabel 4.C.2 Diseminasi Hasil PkM (PRD §8.30). `?entri=<id>` / `?entri=baru` addresses the sheet
 * and `?riwayat=diseminasi:<id>` the history drawer, both surviving a refresh.
 *
 * Reachable by every role holding `entries.manage_own` (Kaprodi, Admin Prodi, DTPR) —
 * `diseminasi.ownerMode` is `'dosen'`. Unlike every other Kriteria 4 screen, there is no
 * `canPickDosen`/`fixedDosen` split to compute here: the owner is the linked PkM's current Ketua,
 * resolved server-side on every save, never a form choice for any role.
 */
export async function Table4c2DiseminasiPkmScreen({ searchParams }: ScreenProps) {
  const user = await requireCapability('entries.manage_own');
  const period = await getActivePeriodQuery();

  if (!period) return <NoPeriodState />;

  const params = await searchParams;
  const entri = one(params.entri);
  const [riwayatEntityType, riwayatId] = (one(params.riwayat) ?? '').split(':');

  const canManageAll = canPerform(user, 'entries.manage_all');

  const [rows, tableStatus, history] = await Promise.all([
    listDiseminasiPkmQuery(),
    getTableStatusQuery('4.C.2'),
    riwayatEntityType && riwayatId && UUID.test(riwayatId) ? getEntryHistoryQuery(riwayatEntityType, riwayatId) : Promise.resolve(null),
  ]);

  const openRecord = entri === 'baru' ? 'baru' : entri && UUID.test(entri) ? await getDiseminasiPkmQuery(entri) : null;
  const openRecordBukti = openRecord && openRecord !== 'baru' ? await listEntryEvidenceQuery('diseminasi', openRecord.id) : [];

  const readOnly = period.status === 'locked';
  const isKaprodi = canPerform(user, 'entries.verify');
  const recordReturn = openRecord && openRecord !== 'baru' && openRecord.status === 'returned' ? findReturnEvent(await getEntryHistoryQuery('diseminasi', openRecord.id)) : null;

  return (
    <div>
      {readOnly && period.lockedAt ? <LockedPeriodBanner tsLabel={period.ts.label} lockedAt={period.lockedAt} /> : null}
      <DiseminasiPkmPanel
        rows={rows}
        tableStatus={tableStatus?.status}
        openRecord={openRecord}
        openRecordBukti={openRecordBukti}
        years={[period.ts2, period.ts1, period.ts]}
        isKaprodi={isKaprodi}
        readOnly={readOnly}
        returnedBy={recordReturn?.by ?? null}
        returnedAt={recordReturn?.at ?? null}
        historyEntries={riwayatEntityType === 'diseminasi' ? history : null}
        tabs={kriteria4Tables(canManageAll)}
      />
    </div>
  );
}
