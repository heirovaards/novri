'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Share2 } from 'lucide-react';
import { toast } from 'sonner';
import type { TableStatus } from '@shared/types/table-status.type';
import type { EntryStatus } from '@shared/types/entry-status.type';
import type { FileRef } from '@shared/types/file-ref.type';
import type { ResolvedYear } from '@shared/types/period.type';
import { deleteEntryAction } from '@backend/features/verification/actions/delete-entry.action';
import type { DiseminasiPkmRow } from '@backend/features/kriteria-4/queries/list-diseminasi-pkm.query';
import type { DiseminasiPkmDetail } from '@backend/features/kriteria-4/queries/get-diseminasi-pkm.query';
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
import { TsChip } from '../../../shared/components/lkps/ts-chip.component';
import { CriterionTabs } from '../../../shared/components/layout/criterion-tabs.component';
import type { CriterionTab } from '../../../shared/components/layout/criterion-tabs.component';
import { DiseminasiPkmForm } from './diseminasi-pkm-form.component';

export type DiseminasiPkmPanelProps = {
  rows: DiseminasiPkmRow[];
  tableStatus?: TableStatus;
  /** The row `?entri=<id>` addresses, or `'baru'` for an empty form, or `null` when none is open. */
  openRecord: DiseminasiPkmDetail | 'baru' | null;
  openRecordBukti: FileRef[];
  /** The active period's TS-2/TS-1/TS years, for the Tahun Akademik picker and column chip. */
  years: ResolvedYear[];
  isKaprodi: boolean;
  readOnly: boolean;
  returnedBy: string | null;
  returnedAt: Date | null;
  /** Non-null while `?riwayat=diseminasi:<id>` addresses one of these rows. */
  historyEntries: EntryHistoryRow[] | null;
  /** This screen's own criterion tabs, already filtered for the caller. */
  tabs: CriterionTab[];
};

/**
 * The 4.C.2 Diseminasi Hasil PkM list + sheet (PRD §8.30), the client half of
 * `Table4c2DiseminasiPkmScreen` (server) per the `server_client_component_split` book. Unlike
 * every other Kriteria 4 panel, there is no `canPickDosen`/`fixedDosen` prop pair at all — the
 * owner here is never user-facing, for any role, so the "DTPR sees only their own" framing those
 * panels show is pointless; a DTPR's own rows are simply whatever `listDiseminasiPkmQuery`
 * narrows down to.
 */
export function DiseminasiPkmPanel({ rows, tableStatus, openRecord, openRecordBukti, years, isKaprodi, readOnly, returnedBy, returnedAt, historyEntries, tabs }: DiseminasiPkmPanelProps) {
  const router = useRouter();
  const [search, setSearch] = useState('');
  const [deleteTarget, setDeleteTarget] = useState<DiseminasiPkmRow | null>(null);

  /** Every sub-view of this panel is addressed by search param, so it survives a refresh. */
  function setParam(key: 'entri' | 'riwayat', value: string | null) {
    const params = new URLSearchParams();
    if (value !== null) params.set(key, value);
    const query = params.toString();
    router.push(query ? `/kriteria-4/diseminasi-pkm?${query}` : '/kriteria-4/diseminasi-pkm');
  }

  const record = openRecord === 'baru' ? null : openRecord;

  const filtered = rows.filter((row) => {
    if (!search.trim()) return true;
    const term = search.trim().toLowerCase();
    return row.dosenNama.toLowerCase().includes(term) || (row.pkmJudul ?? '').toLowerCase().includes(term);
  });

  const countsByStatus = rows.reduce<Record<EntryStatus, number>>(
    (counts, row) => ({ ...counts, [row.status]: counts[row.status] + 1 }),
    { draft: 0, submitted: 0, verified: 0, returned: 0 },
  );

  const columns: DataTableColumn<DiseminasiPkmRow>[] = [
    {
      key: 'judul',
      header: 'Judul',
      cell: (row) => (
        <div className="flex flex-col">
          <span>{row.pkmJudul ?? '—'}</span>
          <span className="text-xs text-muted-foreground">{row.dosenNama}</span>
        </div>
      ),
    },
    { key: 'lingkup', header: 'Diseminasi Hasil PkM', cell: (row) => row.lingkup ?? '—' },
    { key: 'tahun', header: 'Tahun', cell: (row) => <TsChip year={row.year} /> },
    { key: 'bukti', header: 'Bukti', cell: (row) => (row.buktiCount > 0 ? `${row.buktiCount} berkas` : '—') },
    { key: 'status', header: 'Status', cell: (row) => <StatusBadge status={row.status} /> },
    {
      key: 'actions',
      header: '',
      align: 'right',
      cell: (row) => (
        <EntryRowActions
          rowLabel={row.pkmJudul ?? 'Diseminasi'}
          onEdit={readOnly ? undefined : () => setParam('entri', row.id)}
          onHistory={() => setParam('riwayat', `diseminasi:${row.id}`)}
          onDelete={readOnly ? undefined : () => setDeleteTarget(row)}
        />
      ),
    },
  ];

  async function handleDelete() {
    if (!deleteTarget) return;
    const result = await deleteEntryAction({ entityType: 'diseminasi', id: deleteTarget.id, rowVersion: deleteTarget.rowVersion });
    if (result.ok) {
      toast.success('Entri dihapus.');
      setDeleteTarget(null);
      router.refresh();
      return;
    }
    toast.error(result.message);
  }

  const canAdd = !readOnly;

  return (
    <div>
      <TableWorkHeader
        tableCode="4.C.2"
        title="Diseminasi Hasil PkM"
        status={tableStatus}
        previewHref="/kriteria-4/pratinjau"
        addLabel="Diseminasi"
        onAdd={canAdd ? () => setParam('entri', 'baru') : undefined}
        importKey="4c2"
        importDisabled={readOnly}
      />
      <CriterionTabs tables={tabs} activeCode="4.C.2" />

      <div className="flex flex-col gap-4 rounded-md border border-border p-4">
        <FilterBar search={search} onSearchChange={setSearch} />

        {rows.length === 0 ? (
          <EmptyState icon={Share2} message="Belum ada Diseminasi Hasil PkM untuk periode ini." actionLabel={canAdd ? 'Tambah Diseminasi' : undefined} onAction={canAdd ? () => setParam('entri', 'baru') : undefined} />
        ) : filtered.length === 0 ? (
          <EmptyState icon={Share2} message="Tidak ada entri yang cocok dengan pencarian." />
        ) : (
          <>
            <DataTable columns={columns} rows={filtered} total={filtered.length} page={1} pageSize={25} onPageChange={() => {}} onPageSizeChange={() => {}} onRowClick={readOnly ? undefined : (row) => setParam('entri', row.id)} />
            <EntryCountFooter countsByStatus={countsByStatus} />
          </>
        )}
      </div>

      {openRecord !== null ? (
        <DiseminasiPkmForm
          // Remount per row: the form's `defaultValues` are read once, so switching rows through
          // the URL would otherwise keep the previous row's values.
          key={record?.id ?? 'baru'}
          open
          record={record}
          years={years}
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
          onHistory={record ? () => setParam('riwayat', `diseminasi:${record.id}`) : undefined}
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
