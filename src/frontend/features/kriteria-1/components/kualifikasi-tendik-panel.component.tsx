'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { UserCog } from 'lucide-react';
import { toast } from 'sonner';
import type { TableStatus } from '@shared/types/table-status.type';
import type { EntryStatus } from '@shared/types/entry-status.type';
import { deleteEntryAction } from '@backend/features/verification/actions/delete-entry.action';
import type { KualifikasiTendikRow } from '@backend/features/kriteria-1/queries/list-kualifikasi-tendik.query';
import type { KualifikasiTendikDetail } from '@backend/features/kriteria-1/queries/get-kualifikasi-tendik.query';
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
import { KualifikasiTendikForm } from './kualifikasi-tendik-form.component';

/**
 * The seven pages of Kriteria 1, hardcoded here rather than read from `appRoutes`: this phase's
 * table verticals are built in parallel against a leader who adds these exact routes to
 * `appRoutes`/`navItems` only after every vertical reports back, so no two subagents may edit that
 * shared file. The paths match TRD §7's routing table verbatim.
 */
const KRITERIA_1_TABLES: CriterionTab[] = [
  { code: 'Gambar 1.A', href: '/kriteria-1/struktur-organisasi' },
  { code: '1.A.1', href: '/kriteria-1/pimpinan-unit' },
  { code: '1.A.2', href: '/kriteria-1/sumber-dana' },
  { code: '1.A.3', href: '/kriteria-1/penggunaan-dana' },
  { code: '1.A.4', href: '/kriteria-1/ewmp' },
  { code: '1.A.5', href: '/kriteria-1/kualifikasi-tendik' },
  { code: '1.B', href: '/kriteria-1/unit-spmi' },
  { code: 'Pratinjau', href: '/kriteria-1/pratinjau' },
];

/** The eight education columns PRD §8.9 sums into the work-list's "Total" column. */
const EDUCATION_KEYS = ['nS3', 'nS2', 'nS1', 'nD4', 'nD3', 'nD2', 'nD1', 'nSma'] as const;

function totalPendidikan(row: KualifikasiTendikRow): number {
  return EDUCATION_KEYS.reduce((sum, key) => sum + (row[key] ?? 0), 0);
}

export type KualifikasiTendikPanelProps = {
  rows: KualifikasiTendikRow[];
  tableStatus?: TableStatus;
  /** The row `?entri=<id>` addresses, or `'baru'` for an empty form, or `null` when none is open. */
  openRecord: KualifikasiTendikDetail | 'baru' | null;
  jenisOptions: RefOptionPickerItem[];
  isKaprodi: boolean;
  readOnly: boolean;
  returnedBy: string | null;
  returnedAt: Date | null;
  /** Non-null while `?riwayat=tendik_kualifikasi:<id>` addresses one of these rows. */
  historyEntries: EntryHistoryRow[] | null;
};

export function KualifikasiTendikPanel({
  rows,
  tableStatus,
  openRecord,
  jenisOptions,
  isKaprodi,
  readOnly,
  returnedBy,
  returnedAt,
  historyEntries,
}: KualifikasiTendikPanelProps) {
  const router = useRouter();
  const [search, setSearch] = useState('');
  // A confirmation is transient and carries no state worth linking to, so it stays local; the
  // sheet and the history drawer are addressed by search param instead.
  const [deleteTarget, setDeleteTarget] = useState<KualifikasiTendikRow | null>(null);

  /** Every sub-view of this panel is addressed by search param, so it survives a refresh. */
  function setParam(key: 'entri' | 'riwayat', value: string | null) {
    const params = new URLSearchParams();
    if (value !== null) params.set(key, value);
    const query = params.toString();
    router.push(query ? `/kriteria-1/kualifikasi-tendik?${query}` : '/kriteria-1/kualifikasi-tendik');
  }

  const record = openRecord === 'baru' ? null : openRecord;

  const filtered = rows.filter((row) => {
    if (!search.trim()) return true;
    const term = search.trim().toLowerCase();
    return (row.jenisLabel ?? '').toLowerCase().includes(term) || (row.unitKerja ?? '').toLowerCase().includes(term);
  });

  const countsByStatus = rows.reduce<Record<EntryStatus, number>>(
    (counts, row) => ({ ...counts, [row.status]: counts[row.status] + 1 }),
    { draft: 0, submitted: 0, verified: 0, returned: 0 },
  );

  const columns: DataTableColumn<KualifikasiTendikRow>[] = [
    { key: 'jenisLabel', header: 'Jenis Tenaga Kependidikan', cell: (row) => row.jenisLabel ?? '—' },
    { key: 'total', header: 'Total', align: 'right', cell: (row) => totalPendidikan(row) },
    { key: 'unitKerja', header: 'Unit Kerja', cell: (row) => row.unitKerja ?? '—' },
    { key: 'bukti', header: 'Bukti', cell: (row) => (row.buktiCount > 0 ? `${row.buktiCount} berkas` : '—') },
    { key: 'status', header: 'Status', cell: (row) => <StatusBadge status={row.status} /> },
    {
      key: 'actions',
      header: '',
      align: 'right',
      cell: (row) => (
        <EntryRowActions
          rowLabel={row.jenisLabel ?? row.unitKerja ?? 'tenaga kependidikan'}
          onEdit={readOnly ? undefined : () => setParam('entri', row.id)}
          onHistory={() => setParam('riwayat', `tendik_kualifikasi:${row.id}`)}
          onDelete={readOnly ? undefined : () => setDeleteTarget(row)}
        />
      ),
    },
  ];

  async function handleDelete() {
    if (!deleteTarget) return;
    const result = await deleteEntryAction({ entityType: 'tendik_kualifikasi', id: deleteTarget.id, rowVersion: deleteTarget.rowVersion });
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
        tableCode="1.A.5"
        title="Kualifikasi Tenaga Kependidikan"
        status={tableStatus}
        previewHref="/kriteria-1/pratinjau"
        addLabel="Tenaga Kependidikan"
        onAdd={readOnly ? undefined : () => setParam('entri', 'baru')}
        importKey="1a5"
        importDisabled={readOnly}
      />
      <CriterionTabs tables={KRITERIA_1_TABLES} activeCode="1.A.5" />

      <div className="flex flex-col gap-4 rounded-md border border-border p-4">
        <FilterBar search={search} onSearchChange={setSearch} />

        {rows.length === 0 ? (
          <EmptyState
            icon={UserCog}
            message="Belum ada tenaga kependidikan untuk tahun ini."
            actionLabel={readOnly ? undefined : 'Tambah Tenaga Kependidikan'}
            onAction={readOnly ? undefined : () => setParam('entri', 'baru')}
          />
        ) : filtered.length === 0 ? (
          <EmptyState icon={UserCog} message="Tidak ada tenaga kependidikan yang cocok dengan pencarian." />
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
        <KualifikasiTendikForm
          // Remount per row: the form's `defaultValues` are read once, so switching rows through
          // the URL would otherwise keep the previous row's values.
          key={record?.id ?? 'baru'}
          open
          record={record}
          jenisOptions={jenisOptions}
          initialBukti={record?.bukti ?? []}
          isKaprodi={isKaprodi}
          readOnly={readOnly}
          returnedBy={returnedBy}
          returnedAt={returnedAt}
          onClose={() => setParam('entri', null)}
          onSaved={() => {
            setParam('entri', null);
            router.refresh();
          }}
          onHistory={record ? () => setParam('riwayat', `tendik_kualifikasi:${record.id}`) : undefined}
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
