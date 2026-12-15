import { requireCapability } from '@backend/auth/require-capability';
import { canPerform } from '@shared/permissions/can-perform';
import type { ScreenProps } from '@shared/types/screen-props.type';
import { getActivePeriodQuery } from '@backend/features/period/queries/get-active-period.query';
import { getVisiMisiQuery } from '@backend/features/kriteria-6/queries/get-visi-misi.query';
import { getEntryHistoryQuery } from '@backend/features/audit/queries/get-entry-history.query';
import type { EntryHistoryRow } from '@backend/features/audit/queries/get-entry-history.query';
import { PageHeader } from '../../../shared/components/layout/page-header.component';
import { NoPeriodState } from '../../../shared/components/layout/no-period-state.component';
import { LockedPeriodBanner } from '../../../shared/components/layout/locked-period-banner.component';
import { TableImportButton } from '../../import/components/table-import-button.component';
import { VisiMisiForm } from '../components/visi-misi-form.component';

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
 * Tabel 6 Kesesuaian Visi, Misi (PRD §8.34, DESIGN §7.5). Every role reaches this page under PRD §5 D-21, which granted `entries.manage_all` to all
 * five roles; `visi_misi` is `ownerMode: 'prodi'`, so there is no personal owner to narrow by. `?riwayat=visi_misi:<id>` addresses the history
 * drawer, surviving a refresh.
 */
export async function Table6VisiMisiScreen({ searchParams }: ScreenProps) {
  const user = await requireCapability('entries.manage_all');
  const period = await getActivePeriodQuery();

  if (!period) {
    return (
      <div>
        <PageHeader title="Kesesuaian Visi, Misi" />
        <NoPeriodState />
      </div>
    );
  }

  const params = await searchParams;
  const [riwayatEntityType, riwayatId] = (one(params.riwayat) ?? '').split(':');

  const [record, history] = await Promise.all([
    getVisiMisiQuery(),
    riwayatEntityType && riwayatId && UUID.test(riwayatId) ? getEntryHistoryQuery(riwayatEntityType, riwayatId) : Promise.resolve(null),
  ]);

  const readOnly = period.status === 'locked';
  const isKaprodi = canPerform(user, 'entries.verify');
  const recordReturn = record?.status === 'returned' ? findReturnEvent(await getEntryHistoryQuery('visi_misi', record.id)) : null;

  return (
    <div>
      <PageHeader title="Kesesuaian Visi, Misi" status={record?.status} actions={<TableImportButton importKey="6" disabled={readOnly} />} />
      {readOnly && period.lockedAt ? <LockedPeriodBanner tsLabel={period.ts.label} lockedAt={period.lockedAt} /> : null}
      <VisiMisiForm
        record={record}
        isKaprodi={isKaprodi}
        readOnly={readOnly}
        returnedBy={recordReturn?.by ?? null}
        returnedAt={recordReturn?.at ?? null}
        historyEntries={riwayatEntityType === 'visi_misi' ? history : null}
      />
    </div>
  );
}
