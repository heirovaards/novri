import { requireCapability } from '@backend/auth/require-capability';
import { canPerform } from '@shared/permissions/can-perform';
import type { ScreenProps } from '@shared/types/screen-props.type';
import { getActivePeriodQuery } from '@backend/features/period/queries/get-active-period.query';
import { getIdentitasStatusQuery } from '@backend/features/identitas/queries/get-identitas-status.query';
import { listTimPenyusunQuery } from '@backend/features/identitas/queries/list-tim-penyusun.query';
import { getTimPenyusunQuery } from '@backend/features/identitas/queries/get-tim-penyusun.query';
import { getEntryHistoryQuery } from '@backend/features/audit/queries/get-entry-history.query';
import type { EntryHistoryRow } from '@backend/features/audit/queries/get-entry-history.query';
import { PageHeader } from '../../../shared/components/layout/page-header.component';
import { NoPeriodState } from '../../../shared/components/layout/no-period-state.component';
import { LockedPeriodBanner } from '../../../shared/components/layout/locked-period-banner.component';
import { TableImportButton } from '../../import/components/table-import-button.component';
import { TimPenyusunPanel } from '../components/tim-penyusun-panel.component';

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
 * Identitas Tim Penyusun (PRD §8.3) as the entry-list pattern of DESIGN §7.3, with the columns
 * DESIGN §7.9 names. `?entri=` addresses the sheet, `?riwayat=tim_penyusun:<id>` the drawer.
 */
export async function TimPenyusunScreen({ searchParams }: ScreenProps) {
  const user = await requireCapability('entries.manage_all');
  const period = await getActivePeriodQuery();

  if (!period) {
    return (
      <div>
        <PageHeader title="Identitas Tim Penyusun" />
        <NoPeriodState />
      </div>
    );
  }

  const params = await searchParams;
  const entri = one(params.entri);
  const [riwayatEntityType, riwayatId] = (one(params.riwayat) ?? '').split(':');

  const [rows, identitasStatus, history] = await Promise.all([
    listTimPenyusunQuery(),
    getIdentitasStatusQuery(),
    riwayatEntityType === 'tim_penyusun' && riwayatId && UUID.test(riwayatId) ? getEntryHistoryQuery(riwayatEntityType, riwayatId) : Promise.resolve(null),
  ]);

  const openRecord = entri === 'baru' ? 'baru' : entri && UUID.test(entri) ? await getTimPenyusunQuery(entri) : null;
  const returnEvent =
    openRecord && openRecord !== 'baru' && openRecord.status === 'returned'
      ? findReturnEvent(await getEntryHistoryQuery('tim_penyusun', openRecord.id))
      : null;

  const readOnly = period.status === 'locked';

  return (
    <div>
      <PageHeader
        title="Identitas Tim Penyusun"
        status={identitasStatus?.parts.find((part) => part.key === 'tim_penyusun')?.status}
        actions={<TableImportButton importKey="tim-penyusun" disabled={readOnly} />}
      />
      {readOnly && period.lockedAt ? <LockedPeriodBanner tsLabel={period.ts.label} lockedAt={period.lockedAt} /> : null}
      <TimPenyusunPanel
        rows={rows}
        openRecord={openRecord}
        isKaprodi={canPerform(user, 'entries.verify')}
        readOnly={readOnly}
        returnedBy={returnEvent?.by ?? null}
        returnedAt={returnEvent?.at ?? null}
        historyEntries={history}
      />
    </div>
  );
}
