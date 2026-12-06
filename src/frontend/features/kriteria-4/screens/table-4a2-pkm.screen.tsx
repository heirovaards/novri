import { requireCapability } from '@backend/auth/require-capability';
import { canPerform } from '@shared/permissions/can-perform';
import type { ScreenProps } from '@shared/types/screen-props.type';
import { getActivePeriodQuery } from '@backend/features/period/queries/get-active-period.query';
import { getTableStatusQuery } from '@backend/features/period/queries/get-table-status.query';
import { getPeriodAttachmentQuery } from '@backend/features/period/queries/get-period-attachment.query';
import { listPkmQuery } from '@backend/features/kriteria-4/queries/list-pkm.query';
import { getPkmQuery } from '@backend/features/kriteria-4/queries/get-pkm.query';
import { getOwnDosenQuery } from '@backend/features/kriteria-1/queries/get-own-dosen.query';
import { listRefOptionsForFormQuery } from '@backend/features/master/queries/list-ref-options-for-form.query';
import { listLinkedOutputsQuery } from '@backend/features/tridharma/queries/list-linked-outputs.query';
import { listEntryEvidenceQuery } from '@backend/features/evidence/queries/list-entry-evidence.query';
import { getEntryHistoryQuery } from '@backend/features/audit/queries/get-entry-history.query';
import type { EntryHistoryRow } from '@backend/features/audit/queries/get-entry-history.query';
import { NoPeriodState } from '../../../shared/components/layout/no-period-state.component';
import { LockedPeriodBanner } from '../../../shared/components/layout/locked-period-banner.component';
import type { CriterionTab } from '../../../shared/components/layout/criterion-tabs.component';
import { PeriodAttachmentUploader } from '../../period/components/period-attachment-uploader.component';
import { PkmWorkPanel } from '../components/pkm-work-panel.component';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * This phase's six Kriteria 4 routes, hardcoded per screen like `kriteria3Tables` in
 * `table-3a2-penelitian.screen.tsx` — each item-2 thinker owns a different screen file, so no
 * shared constant may be edited by more than one of them at once. Filtered per the PRD's own
 * design decision: a DTPR (not `entries.manage_all`) never sees 4.A.1 (Prodi-only) or Pratinjau
 * in the tab strip.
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
 * Tabel 4.A.2 PkM DTPR, Hibah dan Pembiayaan PkM (PRD §8.28). `?entri=<id>` / `?entri=baru`
 * addresses the sheet and `?riwayat=tridharma:<id>` the history drawer, both surviving a refresh.
 *
 * Reachable by every role holding `entries.manage_own` (Kaprodi, Admin Prodi, DTPR), unlike
 * 4.A.1 (Prodi-owned, `entries.manage_all` only) — `tridharma.ownerMode` is `'dosen'`.
 * `canManageAll` decides whether the form offers the full Ketua picker or fixes it to the
 * caller's own Dosen (`getOwnDosenQuery`), per PRD §8.28 (same as §8.22): "DTPR users: fixed to
 * themselves" — the real authorisation still lives server-side in
 * `assertEntryAccess`/`buildOwnershipFilter`.
 *
 * The Roadmap PkM period attachment renders above the table; only `entries.manage_all` may
 * actually save it (`savePeriodAttachmentAction`'s own gate), so the uploader is read-only for a
 * DTPR regardless of the period's lock state.
 */
export async function Table4a2PkmScreen({ searchParams }: ScreenProps) {
  const user = await requireCapability('entries.manage_own');
  const period = await getActivePeriodQuery();

  if (!period) return <NoPeriodState />;

  const params = await searchParams;
  const entri = one(params.entri);
  const [riwayatEntityType, riwayatId] = (one(params.riwayat) ?? '').split(':');

  const canManageAll = canPerform(user, 'entries.manage_all');

  const [rows, tableStatus, roadmapFile, history, fixedDosen] = await Promise.all([
    listPkmQuery(),
    getTableStatusQuery('4.A.2'),
    getPeriodAttachmentQuery('roadmap_pkm'),
    riwayatEntityType && riwayatId && UUID.test(riwayatId) ? getEntryHistoryQuery(riwayatEntityType, riwayatId) : Promise.resolve(null),
    canManageAll ? Promise.resolve(null) : getOwnDosenQuery(),
  ]);

  const openRecord = entri === 'baru' ? 'baru' : entri && UUID.test(entri) ? await getPkmQuery(entri) : null;
  const [openRecordBukti, openRecordLinkedOutputs, jenisHibahOptions] = await Promise.all([
    openRecord && openRecord !== 'baru' ? listEntryEvidenceQuery('tridharma', openRecord.id) : Promise.resolve([]),
    openRecord && openRecord !== 'baru' ? listLinkedOutputsQuery(openRecord.id) : Promise.resolve([]),
    listRefOptionsForFormQuery('jenis_hibah', openRecord && openRecord !== 'baru' && openRecord.jenisHibahId ? [openRecord.jenisHibahId] : []),
  ]);

  const readOnly = period.status === 'locked';
  const isKaprodi = canPerform(user, 'entries.verify');
  const recordReturn = openRecord && openRecord !== 'baru' && openRecord.status === 'returned' ? findReturnEvent(await getEntryHistoryQuery('tridharma', openRecord.id)) : null;

  return (
    <div>
      {readOnly && period.lockedAt ? <LockedPeriodBanner tsLabel={period.ts.label} lockedAt={period.lockedAt} /> : null}
      <PeriodAttachmentUploader kind="roadmap_pkm" file={roadmapFile} readOnly={readOnly || !canManageAll} />
      <PkmWorkPanel
        rows={rows}
        tableStatus={tableStatus?.status}
        openRecord={openRecord}
        openRecordLinkedOutputs={openRecordLinkedOutputs}
        openRecordBukti={openRecordBukti}
        years={[period.ts2, period.ts1, period.ts]}
        jenisHibahOptions={jenisHibahOptions}
        canPickDosen={canManageAll}
        fixedDosen={fixedDosen}
        isKaprodi={isKaprodi}
        readOnly={readOnly}
        returnedBy={recordReturn?.by ?? null}
        returnedAt={recordReturn?.at ?? null}
        historyEntries={riwayatEntityType === 'tridharma' ? history : null}
        tabs={kriteria4Tables(canManageAll)}
      />
    </div>
  );
}
