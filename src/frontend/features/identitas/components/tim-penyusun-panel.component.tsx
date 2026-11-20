'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { ClipboardList, Plus } from 'lucide-react';
import { toast } from 'sonner';
import type { EntryStatus } from '@shared/types/entry-status.type';
import { appRoutes } from '@shared/constants/app-routes';
import { formatDateId } from '@shared/format/format-date-id';
import { deleteEntryAction } from '@backend/features/verification/actions/delete-entry.action';
import type { TimPenyusunRow } from '@backend/features/identitas/queries/list-tim-penyusun.query';
import type { TimPenyusunDetail } from '@backend/features/identitas/queries/get-tim-penyusun.query';
import type { EntryHistoryRow } from '@backend/features/audit/queries/get-entry-history.query';
import { Button } from '../../../shared/components/ui/button';
import { Card, CardContent } from '../../../shared/components/ui/card';
import { DataTable } from '../../../shared/components/data/data-table.component';
import type { DataTableColumn } from '../../../shared/components/data/data-table.component';
import { EmptyState } from '../../../shared/components/data/empty-state.component';
import { ConfirmDialog } from '../../../shared/components/overlay/confirm-dialog.component';
import { EntryCountFooter } from '../../../shared/components/lkps/entry-count-footer.component';
import { EntryRowActions } from '../../../shared/components/lkps/entry-row-actions.component';
import { HistoryDrawer } from '../../../shared/components/lkps/history-drawer.component';
import { StatusBadge } from '../../../shared/components/lkps/status-badge.component';
import { TimPenyusunForm } from './tim-penyusun-form.component';

/**
 * The interactive half of `TimPenyusunScreen` (DESIGN §7.3 entry-list pattern): the list, the
 * add/edit sheet, the delete confirmation and the history drawer.
 *
 * It is the one `'use client'` wrapper the screen needs — a Server Component cannot hand event
 * handlers to `DataTable` or own the sheet's open state.
 */
export type TimPenyusunPanelProps = {
  rows: TimPenyusunRow[];
  /** The member `?entri=<id>` addresses, `'baru'` for an empty form, or `null` when none is open. */
  openRecord: TimPenyusunDetail | 'baru' | null;
  isKaprodi: boolean;
  readOnly: boolean;
  returnedBy: string | null;
  returnedAt: Date | null;
  /** Non-null while `?riwayat=tim_penyusun:<id>` addresses one of these rows. */
  historyEntries: EntryHistoryRow[] | null;
};

export function TimPenyusunPanel({ rows, openRecord, isKaprodi, readOnly, returnedBy, returnedAt, historyEntries }: TimPenyusunPanelProps) {
  const router = useRouter();
  const [deleteTarget, setDeleteTarget] = useState<TimPenyusunRow | null>(null);

  function setParam(key: 'entri' | 'riwayat', value: string | null) {
    const params = new URLSearchParams();
    if (value !== null) params.set(key, value);
    const query = params.toString();
    router.push(query ? `${appRoutes.identitasTimPenyusun}?${query}` : appRoutes.identitasTimPenyusun);
  }

  const record = openRecord === 'baru' ? null : openRecord;

  const countsByStatus = rows.reduce<Record<EntryStatus, number>>(
    (counts, row) => ({ ...counts, [row.status]: counts[row.status] + 1 }),
    { draft: 0, submitted: 0, verified: 0, returned: 0 },
  );

  const columns: DataTableColumn<TimPenyusunRow>[] = [
    { key: 'no', header: 'No', align: 'right', cell: (row) => String(rows.indexOf(row) + 1) },
    { key: 'nama', header: 'Nama', cell: (row) => row.nama ?? '—' },
    { key: 'nidn', header: 'NIDN', cell: (row) => row.nidn ?? '—' },
    { key: 'jabatan', header: 'Jabatan', cell: (row) => row.jabatan ?? '—' },
    { key: 'tanggalPengisian', header: 'Tanggal Pengisian', cell: (row) => (row.tanggalPengisian ? formatDateId(row.tanggalPengisian) : '—') },
    { key: 'tandaTangan', header: 'Tanda Tangan', cell: (row) => (row.sudahTandaTangan ? 'Sudah' : 'Belum') },
    { key: 'status', header: 'Status', cell: (row) => <StatusBadge status={row.status} /> },
    {
      key: 'actions',
      header: '',
      align: 'right',
      cell: (row) => (
        <EntryRowActions
          rowLabel={row.nama ?? 'anggota tim'}
          onEdit={readOnly ? undefined : () => setParam('entri', row.id)}
          onHistory={() => setParam('riwayat', `tim_penyusun:${row.id}`)}
          onDelete={readOnly ? undefined : () => setDeleteTarget(row)}
        />
      ),
    },
  ];

  async function handleDelete() {
    if (!deleteTarget) return;
    const result = await deleteEntryAction({ entityType: 'tim_penyusun', id: deleteTarget.id, rowVersion: deleteTarget.rowVersion });
    if (result.ok) {
      toast.success('Entri dihapus.');
      setDeleteTarget(null);
      router.refresh();
      return;
    }
    toast.error(result.message);
  }

  return (
    <div className="flex flex-col gap-4">
      {readOnly ? null : (
        <div className="flex justify-end">
          <Button onClick={() => setParam('entri', 'baru')}>
            <Plus aria-hidden className="size-4" /> Tambah Anggota Tim
          </Button>
        </div>
      )}
      <Card>
        <CardContent className="flex flex-col gap-4">
          {rows.length === 0 ? (
            <EmptyState icon={ClipboardList} message="Belum ada anggota tim penyusun untuk periode ini." />
          ) : (
            <>
              <DataTable
                columns={columns}
                rows={rows}
                total={rows.length}
                page={1}
                pageSize={25}
                onPageChange={() => {}}
                onPageSizeChange={() => {}}
                onRowClick={readOnly ? undefined : (row) => setParam('entri', row.id)}
              />
              <EntryCountFooter countsByStatus={countsByStatus} />
            </>
          )}
        </CardContent>
      </Card>

      {openRecord !== null ? (
        <TimPenyusunForm
          // Remount per row: `defaultValues` are read once, so switching rows through the URL
          // would otherwise keep the previous member's values.
          key={record?.id ?? 'baru'}
          open
          record={record}
          isKaprodi={isKaprodi}
          readOnly={readOnly}
          returnedBy={returnedBy}
          returnedAt={returnedAt}
          onClose={() => setParam('entri', null)}
          onSaved={() => {
            setParam('entri', null);
            router.refresh();
          }}
          onHistory={record ? () => setParam('riwayat', `tim_penyusun:${record.id}`) : undefined}
        />
      ) : null}

      <HistoryDrawer open={historyEntries !== null} onOpenChange={(open) => !open && setParam('riwayat', null)} entries={historyEntries ?? []} />

      {deleteTarget ? (
        <ConfirmDialog
          open
          onOpenChange={(open) => !open && setDeleteTarget(null)}
          title="Hapus entri ini?"
          description={
            deleteTarget.status === 'verified'
              ? 'Entri ini sudah terverifikasi dan akan hilang dari tabel resmi. Hapus?'
              : 'Hapus entri ini? Tindakan ini tidak dapat dibatalkan.'
          }
          confirmLabel="Hapus"
          destructive
          onConfirm={handleDelete}
        />
      ) : null}
    </div>
  );
}
