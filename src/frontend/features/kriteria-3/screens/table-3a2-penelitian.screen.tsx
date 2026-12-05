import { requireCapability } from '@backend/auth/require-capability';
import { canPerform } from '@shared/permissions/can-perform';
import type { ScreenProps } from '@shared/types/screen-props.type';
import { getActivePeriodQuery } from '@backend/features/period/queries/get-active-period.query';
import { getTableStatusQuery } from '@backend/features/period/queries/get-table-status.query';
import { getPeriodAttachmentQuery } from '@backend/features/period/queries/get-period-attachment.query';
import { listPenelitianQuery } from '@backend/features/kriteria-3/queries/list-penelitian.query';
import { getPenelitianQuery } from '@backend/features/kriteria-3/queries/get-penelitian.query';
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
import { PenelitianWorkPanel } from '../components/penelitian-work-panel.component';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * This phase's seven Kriteria 3 routes, hardcoded per screen like `prasarana-work-panel
 * .component.tsx`'s own `KRITERIA_3_TABLES` — the four parallel item-2 thinkers each own a
 * different screen file, so no shared constant may be edited by more than one of them at once.
 * Filtered per PRD's D-18 decision: a DTPR (not `entries.manage_all`) never sees 3.A.1 (Prodi-only)
 * or Pratinjau in the tab strip.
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
 * Tabel 3.A.2 Penelitian DTPR, Hibah dan Pembiayaan Penelitian (PRD §8.22). `?entri=<id>` /
 * `?entri=baru` addresses the sheet and `?riwayat=tridharma:<id>` the history drawer, both
 * surviving a refresh.
 *
 * Reachable by every role holding `entries.manage_own` (Kaprodi, Admin Prodi, DTPR), unlike
 * 3.A.1 (Prodi-owned, `entries.manage_all` only) — `tridharma.ownerMode` is `'dosen'`.
 * `canManageAll` decides whether the form offers the full Ketua picker or fixes it to the
 * caller's own Dosen (`getOwnDosenQuery`), per PRD §8.22: "DTPR users: fixed to themselves" — the
 * real authorisation still lives server-side in `assertEntryAccess`/`buildOwnershipFilter`.
 *
 * The Roadmap Penelitian period attachment renders above the table; only `entries.manage_all`
 * may actually save it (`savePeriodAttachmentAction`'s own gate), so the uploader is read-only
 * for a DTPR regardless of the period's lock state.
 */
export async function Table3a2PenelitianScreen({ searchParams }: ScreenProps) {
  const user = await requireCapability('entries.manage_own');
  const period = await getActivePeriodQuery();

  if (!period) return <NoPeriodState />;

  const params = await searchParams;
  const entri = one(params.entri);
  const [riwayatEntityType, riwayatId] = (one(params.riwayat) ?? '').split(':');

  const canManageAll = canPerform(user, 'entries.manage_all');

  const [rows, tableStatus, roadmapFile, history, fixedDosen] = await Promise.all([
    listPenelitianQuery(),
    getTableStatusQuery('3.A.2'),
    getPeriodAttachmentQuery('roadmap_penelitian'),
    riwayatEntityType && riwayatId && UUID.test(riwayatId) ? getEntryHistoryQuery(riwayatEntityType, riwayatId) : Promise.resolve(null),
    canManageAll ? Promise.resolve(null) : getOwnDosenQuery(),
  ]);

  const openRecord = entri === 'baru' ? 'baru' : entri && UUID.test(entri) ? await getPenelitianQuery(entri) : null;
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
      <PeriodAttachmentUploader kind="roadmap_penelitian" file={roadmapFile} readOnly={readOnly || !canManageAll} />
      <PenelitianWorkPanel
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
        tabs={kriteria3Tables(canManageAll)}
      />
    </div>
  );
}
