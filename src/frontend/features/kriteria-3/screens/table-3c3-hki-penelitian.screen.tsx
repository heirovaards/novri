import { requireCapability } from '@backend/auth/require-capability';
import { canPerform } from '@shared/permissions/can-perform';
import type { ScreenProps } from '@shared/types/screen-props.type';
import { getActivePeriodQuery } from '@backend/features/period/queries/get-active-period.query';
import { getTableStatusQuery } from '@backend/features/period/queries/get-table-status.query';
import { listHkiPenelitianQuery } from '@backend/features/kriteria-3/queries/list-hki-penelitian.query';
import { getHkiPenelitianQuery } from '@backend/features/kriteria-3/queries/get-hki-penelitian.query';
import { getOwnDosenQuery } from '@backend/features/kriteria-1/queries/get-own-dosen.query';
import { listRefOptionsForFormQuery } from '@backend/features/master/queries/list-ref-options-for-form.query';
import { listEntryEvidenceQuery } from '@backend/features/evidence/queries/list-entry-evidence.query';
import { getEntryHistoryQuery } from '@backend/features/audit/queries/get-entry-history.query';
import type { EntryHistoryRow } from '@backend/features/audit/queries/get-entry-history.query';
import { NoPeriodState } from '../../../shared/components/layout/no-period-state.component';
import { LockedPeriodBanner } from '../../../shared/components/layout/locked-period-banner.component';
import type { CriterionTab } from '../../../shared/components/layout/criterion-tabs.component';
import { HkiPenelitianPanel } from '../components/hki-penelitian-panel.component';

/**
 * This phase's seven Kriteria 3 routes, hardcoded per screen like `Table3c2PublikasiScreen`'s
 * own copy — each of the four parallel item-2 thinkers owns a different screen file.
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
 * Tabel 3.C.3 Perolehan HKI (Granted), `kind: 'penelitian'` (PRD §8.26). Same ownership shape as
 * `Table3c2PublikasiScreen` — `hki.ownerMode` is `'dosen'`. `?entri=<id>` / `?entri=baru`
 * addresses the sheet and `?riwayat=hki:<id>` the history drawer, both surviving a refresh.
 */
export async function Table3c3HkiPenelitianScreen({ searchParams }: ScreenProps) {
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
    listHkiPenelitianQuery(),
    getTableStatusQuery('3.C.3'),
    riwayatEntityType && riwayatId && uuid.test(riwayatId) ? getEntryHistoryQuery(riwayatEntityType, riwayatId) : Promise.resolve(null),
    canPickDosen ? Promise.resolve(null) : getOwnDosenQuery(),
    listRefOptionsForFormQuery('jenis_hki'),
  ]);

  const openRecord = entri === 'baru' ? 'baru' : entri && uuid.test(entri) ? await getHkiPenelitianQuery(entri) : null;
  const openRecordBukti = openRecord && openRecord !== 'baru' ? await listEntryEvidenceQuery('hki', openRecord.id) : [];

  const readOnly = period.status === 'locked';
  const isKaprodi = canPerform(user, 'entries.verify');
  const recordReturn = openRecord && openRecord !== 'baru' && openRecord.status === 'returned' ? findReturnEvent(await getEntryHistoryQuery('hki', openRecord.id)) : null;

  const tabs = canPickDosen ? KRITERIA_3_TABLES : KRITERIA_3_TABLES.filter((table) => table.code !== '3.A.1' && table.code !== 'Pratinjau');

  return (
    <div>
      {readOnly && period.lockedAt ? <LockedPeriodBanner tsLabel={period.ts.label} lockedAt={period.lockedAt} /> : null}
      <HkiPenelitianPanel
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
