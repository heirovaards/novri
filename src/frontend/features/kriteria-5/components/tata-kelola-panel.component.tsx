'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Landmark } from 'lucide-react';
import { toast } from 'sonner';
import type { TableStatus } from '@shared/types/table-status.type';
import type { EntryStatus } from '@shared/types/entry-status.type';
import { deleteEntryAction } from '@backend/features/verification/actions/delete-entry.action';
import type { TataKelolaRow } from '@backend/features/kriteria-5/queries/list-tata-kelola.query';
import type { TataKelolaDetail } from '@backend/features/kriteria-5/queries/get-tata-kelola.query';
import type { RefOptionPickerItem } from '@backend/features/master/queries/list-ref-options-for-form.query';
import type { EntryHistoryRow } from '@backend/features/audit/queries/get-entry-history.query';
import { DataTable } from '../../../shared/components/data/data-table.component';
import type { DataTableColumn } from '../../../shared/components/data/data-table.component';
import { EmptyState } from '../../../shared/components/data/empty-state.component';
import { FilterBar } from '../../../shared/components/data/filter-bar.component';
import { ConfirmDialog } from '../../../shared/components/overlay/confirm-dialog.component';
import { EntryCountFooter } from '../../../shared/components/lkps/entry-count-footer.component';
import { EntryRowActions } from '../../../shared/components/lkps/entry-row-actions.component';
import { HistoryDrawer } from '../../../shared/components/lkps/history-drawer.component';
import { StatusBadge } from '../../../shared/components/lkps/status-badge.component';
import { TableWorkHeader } from '../../../shared/components/lkps/table-work-header.component';
import { CriterionTabs } from '../../../shared/components/layout/criterion-tabs.component';
import type { CriterionTab } from '../../../shared/components/layout/criterion-tabs.component';
import { TataKelolaForm } from './tata-kelola-form.component';

/** This phase's three Kriteria 5 routes, hardcoded per screen like every other criterion's own. */
const KRITERIA_5_TABLES: CriterionTab[] = [
  { code: '5.1', href: '/kriteria-5/tata-kelola' },
  { code: '5.2', href: '/kriteria-5/sarana-pendidikan' },
  { code: 'Pratinjau', href: '/kriteria-5/pratinjau' },
];

const AKSES_LABEL: Record<'lokal' | 'internet', string> = { lokal: 'Lokal', internet: 'Internet' };

export type TataKelolaPanelProps = {
  rows: TataKelolaRow[];
  tableStatus?: TableStatus;
  /** The row `?entri=<id>` addresses, or `'baru'` for an empty form, or `null` when none is open. */
  openRecord: TataKelolaDetail | 'baru' | null;
  jenisOptions: RefOptionPickerItem[];
  isKaprodi: boolean;
  readOnly: boolean;
  returnedBy: string | null;
  returnedAt: Date | null;
  /** Non-null while `?riwayat=tata_kelola:<id>` addresses one of these rows. */
  historyEntries: EntryHistoryRow[] | null;
};

export function TataKelolaPanel({ rows, tableStatus, openRecord, jenisOptions, isKaprodi, readOnly, returnedBy, returnedAt, historyEntries }: TataKelolaPanelProps) {
  const router = useRouter();
  const [search, setSearch] = useState('');
  // A confirmation is transient and carries no state worth linking to, so it stays local; the
  // sheet and the history drawer are addressed by search param instead.
  const [deleteTarget, setDeleteTarget] = useState<TataKelolaRow | null>(null);

  /** Every sub-view of this panel is addressed by search param, so it survives a refresh. */
  function setParam(key: 'entri' | 'riwayat', value: string | null) {
    const params = new URLSearchParams();
    if (value !== null) params.set(key, value);
    const query = params.toString();
    router.push(query ? `/kriteria-5/tata-kelola?${query}` : '/kriteria-5/tata-kelola');
  }

  const record = openRecord === 'baru' ? null : openRecord;

  const filtered = rows.filter((row) => {
    if (!search.trim()) return true;
    const haystack = `${row.jenisLabel} ${row.namaSistem ?? ''}`.toLowerCase();
    return haystack.includes(search.trim().toLowerCase());
  });

  const countsByStatus = rows.reduce<Record<EntryStatus, number>>(
    (counts, row) => ({ ...counts, [row.status]: counts[row.status] + 1 }),
    { draft: 0, submitted: 0, verified: 0, returned: 0 },
  );

  const columns: DataTableColumn<TataKelolaRow>[] = [
    { key: 'jenis', header: 'Jenis Tata Kelola', cell: (row) => row.jenisLabel },
    { key: 'namaSistem', header: 'Nama Sistem Informasi', cell: (row) => row.namaSistem ?? '—' },
    { key: 'akses', header: 'Akses', cell: (row) => (row.akses ? AKSES_LABEL[row.akses] : '—') },
    { key: 'unitPengelola', header: 'Unit Kerja/SDM Pengelola', cell: (row) => row.unitPengelola ?? '—' },
    { key: 'bukti', header: 'Bukti', cell: (row) => (row.evidenceCount > 0 ? `${row.evidenceCount} berkas` : '—') },
    { key: 'status', header: 'Status', cell: (row) => <StatusBadge status={row.status} /> },
    {
      key: 'actions',
      header: '',
      align: 'right',
      cell: (row) => (
        <EntryRowActions
          rowLabel={row.jenisLabel}
          onEdit={readOnly ? undefined : () => setParam('entri', row.id)}
          onHistory={() => setParam('riwayat', `tata_kelola:${row.id}`)}
          onDelete={readOnly ? undefined : () => setDeleteTarget(row)}
        />
      ),
    },
  ];

  async function handleDelete() {
    if (!deleteTarget) return;
    const result = await deleteEntryAction({ entityType: 'tata_kelola', id: deleteTarget.id, rowVersion: deleteTarget.rowVersion });
    if (result.ok) {
      toast.success('Entri dihapus.');
      setDeleteTarget(null);
      router.refresh();
      return;
    }
    toast.error(result.message);
  }

  return (
    <div>
      <TableWorkHeader
        tableCode="5.1"
        title="Sistem Tata Kelola"
        status={tableStatus}
        previewHref="/kriteria-5/pratinjau"
        addLabel="Sistem Tata Kelola"
        onAdd={readOnly ? undefined : () => setParam('entri', 'baru')}
        importKey="51"
        importDisabled={readOnly}
      />
      <CriterionTabs tables={KRITERIA_5_TABLES} activeCode="5.1" />

      <div className="flex flex-col gap-4 rounded-md border border-border p-4">
        <FilterBar search={search} onSearchChange={setSearch} />

        {rows.length === 0 ? (
          <EmptyState icon={Landmark} message="Belum ada Sistem Tata Kelola untuk periode ini." actionLabel={readOnly ? undefined : 'Tambah Sistem Tata Kelola'} onAction={readOnly ? undefined : () => setParam('entri', 'baru')} />
        ) : filtered.length === 0 ? (
          <EmptyState icon={Landmark} message="Tidak ada Sistem Tata Kelola yang cocok dengan pencarian." />
        ) : (
          <>
            <DataTable
              columns={columns}
              rows={filtered}
              total={filtered.length}
              page={1}
              pageSize={25}
              onPageChange={() => {}}
              onPageSizeChange={() => {}}
              onRowClick={readOnly ? undefined : (row) => setParam('entri', row.id)}
            />
            <EntryCountFooter countsByStatus={countsByStatus} />
          </>
        )}
      </div>

      {openRecord !== null ? (
        <TataKelolaForm
          // Remount per row: the form's `defaultValues` are read once, so switching rows through
          // the URL would otherwise keep the previous row's values.
          key={record?.id ?? 'baru'}
          open
          record={record}
          jenisOptions={jenisOptions}
          initialBukti={record?.buktiFiles ?? []}
          isKaprodi={isKaprodi}
          readOnly={readOnly}
          returnedBy={returnedBy}
          returnedAt={returnedAt}
          onClose={() => setParam('entri', null)}
          onSaved={() => {
            setParam('entri', null);
            router.refresh();
          }}
          onHistory={record ? () => setParam('riwayat', `tata_kelola:${record.id}`) : undefined}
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
