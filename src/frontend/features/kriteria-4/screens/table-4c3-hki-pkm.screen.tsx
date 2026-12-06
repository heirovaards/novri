import { requireCapability } from '@backend/auth/require-capability';
import { canPerform } from '@shared/permissions/can-perform';
import type { ScreenProps } from '@shared/types/screen-props.type';
import { getActivePeriodQuery } from '@backend/features/period/queries/get-active-period.query';
import { getTableStatusQuery } from '@backend/features/period/queries/get-table-status.query';
import { listHkiPkmQuery } from '@backend/features/kriteria-4/queries/list-hki-pkm.query';
import { getHkiPkmQuery } from '@backend/features/kriteria-4/queries/get-hki-pkm.query';
import { getOwnDosenQuery } from '@backend/features/kriteria-1/queries/get-own-dosen.query';
import { listRefOptionsForFormQuery } from '@backend/features/master/queries/list-ref-options-for-form.query';
import { listEntryEvidenceQuery } from '@backend/features/evidence/queries/list-entry-evidence.query';
import { getEntryHistoryQuery } from '@backend/features/audit/queries/get-entry-history.query';
import type { EntryHistoryRow } from '@backend/features/audit/queries/get-entry-history.query';
import { NoPeriodState } from '../../../shared/components/layout/no-period-state.component';
import { LockedPeriodBanner } from '../../../shared/components/layout/locked-period-banner.component';
import type { CriterionTab } from '../../../shared/components/layout/criterion-tabs.component';
import { HkiPkmPanel } from '../components/hki-pkm-panel.component';

/**
 * This phase's six Kriteria 4 routes, hardcoded per screen like `kriteria4Tables` in
 * `table-4a2-pkm.screen.tsx` — each item-2 thinker owns a different screen file, so no shared
 * constant may be edited by more than one of them at once.
 */
const KRITERIA_4_TABLES: CriterionTab[] = [
  { code: '4.A.1', href: '/kriteria-4/sarana-pkm' },
  { code: '4.A.2', href: '/kriteria-4/pkm' },
  { code: '4.C.1', href: '/kriteria-4/kerjasama-pkm' },
  { code: '4.C.2', href: '/kriteria-4/diseminasi-pkm' },
  { code: '4.C.3', href: '/kriteria-4/hki-pkm' },
  { code: 'Pratinjau', href: '/kriteria-4/pratinjau' },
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
 * Tabel 4.C.3 Perolehan HKI PkM, `kind: 'pkm'` (PRD §8.31, "identical to §8.26"). Same ownership
 * shape as `Table3c3HkiPenelitianScreen` — `hki.ownerMode` is `'dosen'`. `?entri=<id>` /
 * `?entri=baru` addresses the sheet and `?riwayat=hki:<id>` the history drawer, both surviving a
 * refresh.
 */
export async function Table4c3HkiPkmScreen({ searchParams }: ScreenProps) {
  const user = await requireCapability('entries.manage_own');
  const period = await getActivePeriodQuery();

  if (!period) return <NoPeriodState />;

  const params = await searchParams;
  const entri = one(params.entri);
  const [riwayatEntityType, riwayatId] = (one(params.riwayat) ?? '').split(':');

  const canPickDosen = canPerform(user, 'entries.manage_all');
  const years = [period.ts2, period.ts1, period.ts];
  const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

  const [rows, tableStatus, history, fixedDosen, jenisHkiOptions] = await Promise.all([
    listHkiPkmQuery(),
    getTableStatusQuery('4.C.3'),
    riwayatEntityType && riwayatId && uuid.test(riwayatId) ? getEntryHistoryQuery(riwayatEntityType, riwayatId) : Promise.resolve(null),
    canPickDosen ? Promise.resolve(null) : getOwnDosenQuery(),
    listRefOptionsForFormQuery('jenis_hki'),
  ]);

  const openRecord = entri === 'baru' ? 'baru' : entri && uuid.test(entri) ? await getHkiPkmQuery(entri) : null;
  const openRecordBukti = openRecord && openRecord !== 'baru' ? await listEntryEvidenceQuery('hki', openRecord.id) : [];

  const readOnly = period.status === 'locked';
  const isKaprodi = canPerform(user, 'entries.verify');
  const recordReturn = openRecord && openRecord !== 'baru' && openRecord.status === 'returned' ? findReturnEvent(await getEntryHistoryQuery('hki', openRecord.id)) : null;

  const tabs = canPickDosen ? KRITERIA_4_TABLES : KRITERIA_4_TABLES.filter((table) => table.code !== '4.A.1' && table.code !== 'Pratinjau');

  return (
    <div>
      {readOnly && period.lockedAt ? <LockedPeriodBanner tsLabel={period.ts.label} lockedAt={period.lockedAt} /> : null}
      <HkiPkmPanel
        rows={rows}
        tableStatus={tableStatus?.status}
        openRecord={openRecord}
        openRecordBukti={openRecordBukti}
        years={years}
        jenisHkiOptions={jenisHkiOptions}
        canPickDosen={canPickDosen}
        fixedDosen={fixedDosen}
        isKaprodi={isKaprodi}
        readOnly={readOnly}
        returnedBy={recordReturn?.by ?? null}
        returnedAt={recordReturn?.at ?? null}
        historyEntries={riwayatEntityType === 'hki' ? history : null}
        tabs={tabs}
      />
    </div>
  );
}
