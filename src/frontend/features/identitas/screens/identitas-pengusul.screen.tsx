import { requireCapability } from '@backend/auth/require-capability';
import { canPerform } from '@shared/permissions/can-perform';
import type { ScreenProps } from '@shared/types/screen-props.type';
import { getActivePeriodQuery } from '@backend/features/period/queries/get-active-period.query';
import { getPeriodAttachmentQuery } from '@backend/features/period/queries/get-period-attachment.query';
import { getIdentitasPengusulQuery } from '@backend/features/identitas/queries/get-identitas-pengusul.query';
import { getIdentitasStatusQuery } from '@backend/features/identitas/queries/get-identitas-status.query';
import { listProgramStudiUppsQuery } from '@backend/features/identitas/queries/list-program-studi-upps.query';
import { getProgramStudiUppsQuery } from '@backend/features/identitas/queries/get-program-studi-upps.query';
import { listRefOptionsForFormQuery } from '@backend/features/master/queries/list-ref-options-for-form.query';
import { getEntryHistoryQuery } from '@backend/features/audit/queries/get-entry-history.query';
import type { EntryHistoryRow } from '@backend/features/audit/queries/get-entry-history.query';
import { getIdentitasPreviewQuery } from '@backend/features/export/queries/get-identitas-preview.query';
import { PageHeader } from '../../../shared/components/layout/page-header.component';
import { NoPeriodState } from '../../../shared/components/layout/no-period-state.component';
import { LockedPeriodBanner } from '../../../shared/components/layout/locked-period-banner.component';
import { TableImportButton } from '../../import/components/table-import-button.component';
import { IdentitasPengusulForm } from '../components/identitas-pengusul-form.component';
import { IdentitasPratinjauDialog } from '../components/identitas-pratinjau-dialog.component';
import { ProgramStudiUppsPanel } from '../components/program-studi-upps-panel.component';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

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
 * Identitas Pengusul (PRD §8.1) and Daftar Program Studi di UPPS (PRD §8.2) on one page, as
 * DESIGN §7.9 lays them out: the type S form card above, the entry list below.
 *
 * `?entri=<id>` / `?entri=baru` addresses the Daftar PS sheet and `?riwayat=<entityType>:<id>` the
 * history drawer, so both survive a refresh and can be linked to.
 */
export async function IdentitasPengusulScreen({ searchParams }: ScreenProps) {
  const user = await requireCapability('entries.manage_all');
  const period = await getActivePeriodQuery();

  if (!period) {
    return (
      <div>
        <PageHeader title="Identitas Pengusul" />
        <NoPeriodState />
      </div>
    );
  }

  const params = await searchParams;
  const entri = one(params.entri);
  const [riwayatEntityType, riwayatId] = (one(params.riwayat) ?? '').split(':');

  const [record, rows, peringkatOptions, skPendirian, skPembukaan, skAkreditasi, identitasStatus, history] = await Promise.all([
    getIdentitasPengusulQuery(),
    listProgramStudiUppsQuery(),
    listRefOptionsForFormQuery('peringkat_akreditasi'),
    getPeriodAttachmentQuery('sk_pendirian'),
    getPeriodAttachmentQuery('sk_pembukaan'),
    getPeriodAttachmentQuery('sk_akreditasi'),
    getIdentitasStatusQuery(),
    riwayatEntityType && riwayatId && UUID.test(riwayatId) ? getEntryHistoryQuery(riwayatEntityType, riwayatId) : Promise.resolve(null),
  ]);

  const openRecord = entri === 'baru' ? 'baru' : entri && UUID.test(entri) ? await getProgramStudiUppsQuery(entri) : null;

  const previewTables = canPerform(user, 'preview.view') ? await getIdentitasPreviewQuery() : [];
  const pengusulReturn = record?.status === 'returned' ? findReturnEvent(await getEntryHistoryQuery('identitas_pengusul', record.id)) : null;
  const uppsReturn =
    openRecord && openRecord !== 'baru' && openRecord.status === 'returned'
      ? findReturnEvent(await getEntryHistoryQuery('upps_program', openRecord.id))
      : null;

  const readOnly = period.status === 'locked';
  const isKaprodi = canPerform(user, 'entries.verify');

  return (
    <div>
      <PageHeader
        title="Identitas Pengusul"
        status={identitasStatus?.overall}
        actions={
          <div className="flex items-center gap-2">
            {previewTables.length > 0 ? <IdentitasPratinjauDialog tables={previewTables} /> : null}
            <TableImportButton importKey="identitas-pengusul" disabled={readOnly} />
          </div>
        }
      />
      {readOnly && period.lockedAt ? <LockedPeriodBanner tsLabel={period.ts.label} lockedAt={period.lockedAt} /> : null}
      <div className="flex flex-col gap-6">
        <IdentitasPengusulForm
          record={record}
          peringkatOptions={peringkatOptions}
          attachments={{ skPendirian, skPembukaan, skAkreditasi }}
          isKaprodi={isKaprodi}
          readOnly={readOnly}
          returnedBy={pengusulReturn?.by ?? null}
          returnedAt={pengusulReturn?.at ?? null}
          historyEntries={riwayatEntityType === 'identitas_pengusul' ? history : null}
        />
        <div className="flex justify-end">
          <TableImportButton importKey="upps-program" disabled={readOnly} label="Impor Excel (Daftar PS)" />
        </div>
        <ProgramStudiUppsPanel
          rows={rows}
          openRecord={openRecord}
          peringkatOptions={peringkatOptions}
          isKaprodi={isKaprodi}
          readOnly={readOnly}
          returnedBy={uppsReturn?.by ?? null}
          returnedAt={uppsReturn?.at ?? null}
          historyEntries={riwayatEntityType === 'upps_program' ? history : null}
        />
      </div>
    </div>
  );
}
