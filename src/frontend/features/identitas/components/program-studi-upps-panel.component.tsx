'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { ListTree, Plus } from 'lucide-react';
import { toast } from 'sonner';
import type { EntryStatus } from '@shared/types/entry-status.type';
import { appRoutes } from '@shared/constants/app-routes';
import { formatDateId } from '@shared/format/format-date-id';
import { formatNumberId } from '@shared/format/format-number-id';
import { deleteEntryAction } from '@backend/features/verification/actions/delete-entry.action';
import type { ProgramStudiUppsRow } from '@backend/features/identitas/queries/list-program-studi-upps.query';
import type { ProgramStudiUppsDetail } from '@backend/features/identitas/queries/get-program-studi-upps.query';
import type { RefOptionPickerItem } from '@backend/features/master/queries/list-ref-options-for-form.query';
import type { EntryHistoryRow } from '@backend/features/audit/queries/get-entry-history.query';
import { Button } from '../../../shared/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '../../../shared/components/ui/card';
import { DataTable } from '../../../shared/components/data/data-table.component';
import type { DataTableColumn } from '../../../shared/components/data/data-table.component';
import { EmptyState } from '../../../shared/components/data/empty-state.component';
import { ConfirmDialog } from '../../../shared/components/overlay/confirm-dialog.component';
import { EntryCountFooter } from '../../../shared/components/lkps/entry-count-footer.component';
import { EntryRowActions } from '../../../shared/components/lkps/entry-row-actions.component';
import { HistoryDrawer } from '../../../shared/components/lkps/history-drawer.component';
import { StatusBadge } from '../../../shared/components/lkps/status-badge.component';
import { ProgramStudiUppsForm } from './program-studi-upps-form.component';

export type ProgramStudiUppsPanelProps = {
  rows: ProgramStudiUppsRow[];
  /** The row `?entri=<id>` addresses, or `'baru'` for an empty form, or `null` when none is open. */
  openRecord: ProgramStudiUppsDetail | 'baru' | null;
  peringkatOptions: RefOptionPickerItem[];
  isKaprodi: boolean;
  readOnly: boolean;
  returnedBy: string | null;
  returnedAt: Date | null;
  /** Non-null while `?riwayat=upps_program:<id>` addresses one of these rows. */
  historyEntries: EntryHistoryRow[] | null;
};

export function ProgramStudiUppsPanel({
  rows,
  openRecord,
  peringkatOptions,
  isKaprodi,
  readOnly,
  returnedBy,
  returnedAt,
  historyEntries,
}: ProgramStudiUppsPanelProps) {
  const router = useRouter();
  // A confirmation is transient and carries no state worth linking to, so it stays local; the
  // sheet and the history drawer are addressed by search param instead.
  const [deleteTarget, setDeleteTarget] = useState<ProgramStudiUppsRow | null>(null);

  /** Every sub-view of this panel is addressed by search param, so it survives a refresh. */
  function setParam(key: 'entri' | 'riwayat', value: string | null) {
    const params = new URLSearchParams();
    if (value !== null) params.set(key, value);
    const query = params.toString();
    router.push(query ? `${appRoutes.identitasPengusul}?${query}` : appRoutes.identitasPengusul);
  }

  const record = openRecord === 'baru' ? null : openRecord;
  const selfTakenElsewhere = rows.some((row) => row.isSelf && row.id !== record?.id);
  const total = rows.reduce((sum, row) => sum + (row.jumlahMahasiswaTs ?? 0), 0);

  const countsByStatus = rows.reduce<Record<EntryStatus, number>>(
    (counts, row) => ({ ...counts, [row.status]: counts[row.status] + 1 }),
    { draft: 0, submitted: 0, verified: 0, returned: 0 },
  );

  const columns: DataTableColumn<ProgramStudiUppsRow>[] = [
    { key: 'jenisProgram', header: 'Jenis Program', cell: (row) => row.jenisProgram ?? '—' },
    {
      key: 'namaPs',
      header: 'Nama Program Studi',
      cell: (row) => (
        <span className="flex flex-col">
          <span>{row.namaPs ?? '—'}</span>
          {row.isSelf ? <span className="text-[13px] text-muted-foreground">Program studi ini</span> : null}
        </span>
      ),
    },
    { key: 'peringkat', header: 'Status/Peringkat', cell: (row) => row.peringkatLabel ?? '—' },
    { key: 'skNomor', header: 'No. SK', cell: (row) => row.skNomor ?? '—' },
    { key: 'skTanggal', header: 'Tgl. SK', cell: (row) => (row.skTanggal ? formatDateId(row.skTanggal) : '—') },
    { key: 'tanggalKadaluarsa', header: 'Tgl. Kadaluarsa', cell: (row) => (row.tanggalKadaluarsa ? formatDateId(row.tanggalKadaluarsa) : '—') },
    {
      key: 'jumlahMahasiswaTs',
      header: 'Jumlah Mahasiswa saat TS',
      align: 'right',
      cell: (row) => (row.jumlahMahasiswaTs === null ? '—' : formatNumberId(row.jumlahMahasiswaTs)),
    },
    { key: 'status', header: 'Status', cell: (row) => <StatusBadge status={row.status} /> },
    {
      key: 'actions',
      header: '',
      align: 'right',
      cell: (row) => (
        <EntryRowActions
          rowLabel={row.namaPs ?? 'program studi'}
          onEdit={readOnly ? undefined : () => setParam('entri', row.id)}
          onHistory={() => setParam('riwayat', `upps_program:${row.id}`)}
          onDelete={readOnly ? undefined : () => setDeleteTarget(row)}
        />
      ),
    },
  ];

  async function handleDelete() {
    if (!deleteTarget) return;
    const result = await deleteEntryAction({ entityType: 'upps_program', id: deleteTarget.id, rowVersion: deleteTarget.rowVersion });
    if (result.ok) {
      toast.success('Entri dihapus.');
      setDeleteTarget(null);
      router.refresh();
      return;
    }
    toast.error(result.message);
  }

  return (
    <Card className="max-w-[960px]">
      <CardHeader className="flex-row items-center justify-between gap-2">
        <CardTitle>Daftar Program Studi di UPPS</CardTitle>
        {readOnly ? null : (
          <Button onClick={() => setParam('entri', 'baru')}>
            <Plus aria-hidden className="size-4" /> Tambah Program Studi
          </Button>
        )}
      </CardHeader>
      <CardContent className="flex flex-col gap-4">
        {rows.length === 0 ? (
          <EmptyState icon={ListTree} message="Belum ada program studi untuk periode ini." />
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
            <div className="flex items-center justify-between border-t border-border pt-2 text-sm font-semibold">
              <span>JUMLAH</span>
              <span className="tabular-nums">{formatNumberId(total)}</span>
            </div>
            <EntryCountFooter countsByStatus={countsByStatus} />
          </>
        )}
      </CardContent>

      {openRecord !== null ? (
        <ProgramStudiUppsForm
          // Remount per row: the form's `defaultValues` are read once, so switching rows through
          // the URL would otherwise keep the previous row's values.
          key={record?.id ?? 'baru'}
          open
          record={record}
          peringkatOptions={peringkatOptions}
          selfTakenElsewhere={selfTakenElsewhere}
          isKaprodi={isKaprodi}
          readOnly={readOnly}
          returnedBy={returnedBy}
          returnedAt={returnedAt}
          onClose={() => setParam('entri', null)}
          onSaved={() => {
            setParam('entri', null);
            router.refresh();
          }}
          onHistory={record ? () => setParam('riwayat', `upps_program:${record.id}`) : undefined}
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
    </Card>
  );
}
