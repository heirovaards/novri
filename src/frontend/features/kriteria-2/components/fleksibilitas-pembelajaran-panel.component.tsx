'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { ListChecks } from 'lucide-react';
import { toast } from 'sonner';
import type { TableStatus } from '@shared/types/table-status.type';
import type { EntryStatus } from '@shared/types/entry-status.type';
import type { ResolvedYear } from '@shared/types/period.type';
import { deleteEntryAction } from '@backend/features/verification/actions/delete-entry.action';
import type { FleksibilitasPembelajaranRow } from '@backend/features/kriteria-2/queries/list-fleksibilitas-pembelajaran.query';
import type { FleksibilitasPembelajaranDetail } from '@backend/features/kriteria-2/queries/get-fleksibilitas-pembelajaran.query';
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
import { FleksibilitasPembelajaranForm } from './fleksibilitas-pembelajaran-form.component';

/**
 * Only the kriteria-2 tables already built, same "each vertical lists only what exists" pattern
 * `AsalMahasiswaPanel`/`KondisiMahasiswaPanel` set: this phase's four verticals are built in
 * parallel against a leader who reconciles `KRITERIA_2_TABLES` across all eleven screens only
 * after every thinker reports back (item 3), so no two thinkers may edit the same shared file.
 */
const KRITERIA_2_TABLES: CriterionTab[] = [
  { code: '2.A.1', href: '/kriteria-2/data-mahasiswa' },
  { code: '2.A.2', href: '/kriteria-2/asal-mahasiswa' },
  { code: '2.A.3', href: '/kriteria-2/kondisi-mahasiswa' },
  { code: '2.B.1', href: '/kriteria-2/isi-pembelajaran' },
  { code: '2.B.2', href: '/kriteria-2/pemetaan-cpl-pl' },
  { code: '2.B.3', href: '/kriteria-2/peta-pemenuhan-cpl' },
  { code: '2.B.4–2.B.5', href: '/kriteria-2/data-lulusan' },
  { code: '2.B.6', href: '/kriteria-2/kepuasan-pengguna' },
  { code: '2.C', href: '/kriteria-2/fleksibilitas-pembelajaran' },
  { code: '2.D', href: '/kriteria-2/rekognisi-lulusan' },
  { code: 'Pratinjau', href: '/kriteria-2/pratinjau' },
];

function count(amount: number | null): string {
  return amount === null ? '—' : String(amount);
}

export type FleksibilitasPembelajaranPanelProps = {
  rows: FleksibilitasPembelajaranRow[];
  tableStatus?: TableStatus;
  /** The row `?entri=<id>` addresses, or `'baru'` for an empty form, or `null` when none is open. */
  openRecord: FleksibilitasPembelajaranDetail | 'baru' | null;
  bentukPembelajaranOptions: RefOptionPickerItem[];
  years: ResolvedYear[];
  isKaprodi: boolean;
  readOnly: boolean;
  returnedBy: string | null;
  returnedAt: Date | null;
  /** Non-null while `?riwayat=fleksibilitas:<id>` addresses one of these rows. */
  historyEntries: EntryHistoryRow[] | null;
};

export function FleksibilitasPembelajaranPanel({
  rows,
  tableStatus,
  openRecord,
  bentukPembelajaranOptions,
  years,
  isKaprodi,
  readOnly,
  returnedBy,
  returnedAt,
  historyEntries,
}: FleksibilitasPembelajaranPanelProps) {
  const router = useRouter();
  const [search, setSearch] = useState('');
  // A confirmation is transient and carries no state worth linking to, so it stays local; the
  // sheet and the history drawer are addressed by search param instead.
  const [deleteTarget, setDeleteTarget] = useState<FleksibilitasPembelajaranRow | null>(null);

  /** Every sub-view of this panel is addressed by search param, so it survives a refresh. */
  function setParam(key: 'entri' | 'riwayat', value: string | null) {
    const params = new URLSearchParams();
    if (value !== null) params.set(key, value);
    const query = params.toString();
    router.push(query ? `/kriteria-2/fleksibilitas-pembelajaran?${query}` : '/kriteria-2/fleksibilitas-pembelajaran');
  }

  const record = openRecord === 'baru' ? null : openRecord;

  const filtered = rows.filter((row) => {
    if (!search.trim()) return true;
    return row.label.toLowerCase().includes(search.trim().toLowerCase());
  });

  const countsByStatus = rows.reduce<Record<EntryStatus, number>>(
    (counts, row) => ({ ...counts, [row.status]: counts[row.status] + 1 }),
    { draft: 0, submitted: 0, verified: 0, returned: 0 },
  );

  const columns: DataTableColumn<FleksibilitasPembelajaranRow>[] = [
    { key: 'label', header: 'Bentuk Pembelajaran', cell: (row) => row.label },
    { key: 'ts2', header: 'TS-2', align: 'right', cell: (row) => count(row.ts2) },
    { key: 'ts1', header: 'TS-1', align: 'right', cell: (row) => count(row.ts1) },
    { key: 'ts', header: 'TS', align: 'right', cell: (row) => count(row.ts) },
    { key: 'bukti', header: 'Bukti', cell: (row) => (row.evidenceCount > 0 ? `${row.evidenceCount} berkas` : '—') },
    { key: 'status', header: 'Status', cell: (row) => <StatusBadge status={row.status} /> },
    {
      key: 'actions',
      header: '',
      align: 'right',
      cell: (row) => (
        <EntryRowActions
          rowLabel={row.label}
          onEdit={readOnly ? undefined : () => setParam('entri', row.id)}
          onHistory={() => setParam('riwayat', `fleksibilitas:${row.id}`)}
          onDelete={readOnly ? undefined : () => setDeleteTarget(row)}
        />
      ),
    },
  ];

  async function handleDelete() {
    if (!deleteTarget) return;
    const result = await deleteEntryAction({ entityType: 'fleksibilitas', id: deleteTarget.id, rowVersion: deleteTarget.rowVersion });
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
        tableCode="2.C"
        title="Fleksibilitas Dalam Proses Pembelajaran"
        status={tableStatus}
        previewHref="/kriteria-2/pratinjau"
        addLabel="Bentuk Pembelajaran"
        onAdd={readOnly ? undefined : () => setParam('entri', 'baru')}
        importKey="2c"
        importDisabled={readOnly}
      />
      <CriterionTabs tables={KRITERIA_2_TABLES} activeCode="2.C" />

      <div className="flex flex-col gap-4 rounded-md border border-border p-4">
        <FilterBar search={search} onSearchChange={setSearch} />

        {rows.length === 0 ? (
          <EmptyState icon={ListChecks} message="Belum ada bentuk pembelajaran untuk periode ini." actionLabel={readOnly ? undefined : 'Tambah Bentuk Pembelajaran'} onAction={readOnly ? undefined : () => setParam('entri', 'baru')} />
        ) : filtered.length === 0 ? (
          <EmptyState icon={ListChecks} message="Tidak ada bentuk pembelajaran yang cocok dengan pencarian." />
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
        <FleksibilitasPembelajaranForm
          // Remount per row: the form's `defaultValues` are read once, so switching rows through
          // the URL would otherwise keep the previous row's values.
          key={record?.id ?? 'baru'}
          open
          record={record}
          bentukPembelajaranOptions={bentukPembelajaranOptions}
          years={years}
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
          onHistory={record ? () => setParam('riwayat', `fleksibilitas:${record.id}`) : undefined}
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
