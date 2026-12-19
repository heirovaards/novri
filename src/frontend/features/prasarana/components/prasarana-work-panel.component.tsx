'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Building2 } from 'lucide-react';
import { toast } from 'sonner';
import type { TableStatus } from '@shared/types/table-status.type';
import type { EntryStatus } from '@shared/types/entry-status.type';
import type { FileRef } from '@shared/types/file-ref.type';
import { deleteEntryAction } from '@backend/features/verification/actions/delete-entry.action';
import type { PrasaranaDetail } from '@backend/features/prasarana/queries/get-prasarana.query';
import type { PrasaranaRow, PrasaranaUsage } from '@backend/features/prasarana/queries/list-prasarana-by-usage.query';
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
import { PrasaranaForm } from './prasarana-form.component';

const USAGE_PRESENTATION: Record<PrasaranaUsage, { tableCode: string; title: string; route: string; importKey: string }> = {
  penelitian: { tableCode: '3.A.1', title: 'Sarana dan Prasarana Penelitian', route: '/kriteria-3/sarana-penelitian', importKey: '3a1' },
  pkm: { tableCode: '4.A.1', title: 'Sarana dan Prasarana PkM', route: '/kriteria-4/sarana-pkm', importKey: '4a1' },
  pendidikan: { tableCode: '5.2', title: 'Sarana Pendidikan', route: '/kriteria-5/sarana-pendidikan', importKey: '52' },
};

const KEPEMILIKAN_LABEL: Record<'M' | 'W', string> = { M: 'M', W: 'W' };
const LISENSI_LABEL: Record<'L' | 'P' | 'T', string> = { L: 'L', P: 'P', T: 'T' };

export type PrasaranaWorkPanelProps = {
  usage: PrasaranaUsage;
  rows: PrasaranaRow[];
  tableStatus?: TableStatus;
  /** The row `?entri=<id>` addresses, or `'baru'` for an empty form, or `null` when none is open. */
  openRecord: PrasaranaDetail | 'baru' | null;
  openRecordBukti: FileRef[];
  isKaprodi: boolean;
  readOnly: boolean;
  returnedBy: string | null;
  returnedAt: Date | null;
  /** Non-null while `?riwayat=prasarana:<id>` addresses one of these rows. */
  historyEntries: EntryHistoryRow[] | null;
  /** This usage's own criterion tabs — differ between 3.A.1/4.A.1/5.2, so the screen supplies them. */
  tabs: CriterionTab[];
};

/**
 * The shared Prasarana list + sheet (PRD §8.21), rendered identically from Tabel 3.A.1, 4.A.1 and
 * 5.2's own screens via `usage`. One row's "Digunakan untuk" tickboxes decide which of those three
 * pages list it — un-ticking one here just drops it from that page next render, the row itself is
 * untouched.
 */
export function PrasaranaWorkPanel({ usage, rows, tableStatus, openRecord, openRecordBukti, isKaprodi, readOnly, returnedBy, returnedAt, historyEntries, tabs }: PrasaranaWorkPanelProps) {
  const router = useRouter();
  const [search, setSearch] = useState('');
  const [deleteTarget, setDeleteTarget] = useState<PrasaranaRow | null>(null);
  const { tableCode, title, route, importKey } = USAGE_PRESENTATION[usage];

  /** Every sub-view of this panel is addressed by search param, so it survives a refresh. */
  function setParam(key: 'entri' | 'riwayat', value: string | null) {
    const params = new URLSearchParams();
    if (value !== null) params.set(key, value);
    const query = params.toString();
    router.push(query ? `${route}?${query}` : route);
  }

  const record = openRecord === 'baru' ? null : openRecord;

  const filtered = rows.filter((row) => !search.trim() || row.nama.toLowerCase().includes(search.trim().toLowerCase()));

  const countsByStatus = rows.reduce<Record<EntryStatus, number>>(
    (counts, row) => ({ ...counts, [row.status]: counts[row.status] + 1 }),
    { draft: 0, submitted: 0, verified: 0, returned: 0 },
  );

  const columns: DataTableColumn<PrasaranaRow>[] = [
    { key: 'nama', header: 'Nama Prasarana', cell: (row) => row.nama },
    { key: 'dayaTampung', header: 'Daya Tampung', align: 'right', cell: (row) => row.dayaTampung ?? '—' },
    { key: 'luasM2', header: 'Luas Ruang (m²)', align: 'right', cell: (row) => row.luasM2 ?? '—' },
    { key: 'kepemilikan', header: 'M/W', cell: (row) => (row.kepemilikan ? KEPEMILIKAN_LABEL[row.kepemilikan] : '—') },
    { key: 'lisensi', header: 'L/P/T', cell: (row) => (row.lisensi ? LISENSI_LABEL[row.lisensi] : '—') },
    { key: 'bukti', header: 'Bukti', cell: (row) => (row.evidenceCount > 0 ? `${row.evidenceCount} berkas` : '—') },
    { key: 'status', header: 'Status', cell: (row) => <StatusBadge status={row.status} /> },
    {
      key: 'actions',
      header: '',
      align: 'right',
      cell: (row) => (
        <EntryRowActions
          rowLabel={row.nama}
          onEdit={readOnly ? undefined : () => setParam('entri', row.id)}
          onHistory={() => setParam('riwayat', `prasarana:${row.id}`)}
          onDelete={readOnly ? undefined : () => setDeleteTarget(row)}
        />
      ),
    },
  ];

  async function handleDelete() {
    if (!deleteTarget) return;
    const result = await deleteEntryAction({ entityType: 'prasarana', id: deleteTarget.id, rowVersion: deleteTarget.rowVersion });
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
        tableCode={tableCode}
        title={title}
        status={tableStatus}
        previewHref={route.replace(/\/[^/]+$/, '/pratinjau')}
        addLabel="Prasarana"
        onAdd={readOnly ? undefined : () => setParam('entri', 'baru')}
        importKey={importKey}
        importDisabled={readOnly}
      />
      <CriterionTabs tables={tabs} activeCode={tableCode} />

      <div className="flex flex-col gap-4 rounded-md border border-border p-4">
        <FilterBar search={search} onSearchChange={setSearch} />

        {rows.length === 0 ? (
          <EmptyState icon={Building2} message="Belum ada prasarana untuk periode ini." actionLabel={readOnly ? undefined : 'Tambah Prasarana'} onAction={readOnly ? undefined : () => setParam('entri', 'baru')} />
        ) : filtered.length === 0 ? (
          <EmptyState icon={Building2} message="Tidak ada prasarana yang cocok dengan pencarian." />
        ) : (
          <>
            <DataTable columns={columns} rows={filtered} total={filtered.length} page={1} pageSize={25} onPageChange={() => {}} onPageSizeChange={() => {}} onRowClick={readOnly ? undefined : (row) => setParam('entri', row.id)} />
            <EntryCountFooter countsByStatus={countsByStatus} />
          </>
        )}
      </div>

      {openRecord !== null ? (
        <PrasaranaForm
          // Remount per row: the form's `defaultValues` are read once, so switching rows through
          // the URL would otherwise keep the previous row's values.
          key={record?.id ?? 'baru'}
          open
          record={record}
          defaultUsage={usage}
          initialBukti={openRecordBukti}
          isKaprodi={isKaprodi}
          readOnly={readOnly}
          returnedBy={returnedBy}
          returnedAt={returnedAt}
          onClose={() => setParam('entri', null)}
          onSaved={() => {
            setParam('entri', null);
            router.refresh();
          }}
          onHistory={record ? () => setParam('riwayat', `prasarana:${record.id}`) : undefined}
        />
      ) : null}

      <HistoryDrawer open={historyEntries !== null} onOpenChange={(open) => !open && setParam('riwayat', null)} entries={historyEntries ?? []} />

      {deleteTarget ? (
        <ConfirmDialog
          open
          onOpenChange={(open) => !open && setDeleteTarget(null)}
          title="Hapus entri ini?"
          description={deleteTarget.status === 'verified' ? 'Entri ini sudah terverifikasi dan akan hilang dari tabel resmi. Hapus?' : 'Hapus entri ini? Tindakan ini tidak dapat dibatalkan.'}
          confirmLabel="Hapus"
          destructive
          onConfirm={handleDelete}
        />
      ) : null}
    </div>
  );
}
