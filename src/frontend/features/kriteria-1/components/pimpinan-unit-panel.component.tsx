'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Users } from 'lucide-react';
import { toast } from 'sonner';
import type { TableStatus } from '@shared/types/table-status.type';
import type { EntryStatus } from '@shared/types/entry-status.type';
import type { FileRef } from '@shared/types/file-ref.type';
import { deleteEntryAction } from '@backend/features/verification/actions/delete-entry.action';
import type { PimpinanUnitRow } from '@backend/features/kriteria-1/queries/list-pimpinan-unit.query';
import type { PimpinanUnitDetail } from '@backend/features/kriteria-1/queries/get-pimpinan-unit.query';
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
import { PimpinanUnitForm } from './pimpinan-unit-form.component';

/**
 * The seven pages of Kriteria 1, hardcoded here rather than read from `appRoutes`: this phase's
 * five table verticals are built in parallel against a leader who adds these exact routes to
 * `appRoutes`/`navItems` only after every vertical reports back (see
 * `biblio/scratchpad/phase-08-kriteria-1-budaya-mutu/prd.md`), so no two subagents may edit that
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

export type PimpinanUnitPanelProps = {
  rows: PimpinanUnitRow[];
  tableStatus?: TableStatus;
  /** The row `?entri=<id>` addresses, or `'baru'` for an empty form, or `null` when none is open. */
  openRecord: PimpinanUnitDetail | 'baru' | null;
  openRecordBukti: FileRef[];
  isKaprodi: boolean;
  readOnly: boolean;
  returnedBy: string | null;
  returnedAt: Date | null;
  /** Non-null while `?riwayat=pimpinan_unit:<id>` addresses one of these rows. */
  historyEntries: EntryHistoryRow[] | null;
};

export function PimpinanUnitPanel({ rows, tableStatus, openRecord, openRecordBukti, isKaprodi, readOnly, returnedBy, returnedAt, historyEntries }: PimpinanUnitPanelProps) {
  const router = useRouter();
  const [search, setSearch] = useState('');
  // A confirmation is transient and carries no state worth linking to, so it stays local; the
  // sheet and the history drawer are addressed by search param instead.
  const [deleteTarget, setDeleteTarget] = useState<PimpinanUnitRow | null>(null);

  /** Every sub-view of this panel is addressed by search param, so it survives a refresh. */
  function setParam(key: 'entri' | 'riwayat', value: string | null) {
    const params = new URLSearchParams();
    if (value !== null) params.set(key, value);
    const query = params.toString();
    router.push(query ? `/kriteria-1/pimpinan-unit?${query}` : '/kriteria-1/pimpinan-unit');
  }

  const record = openRecord === 'baru' ? null : openRecord;

  const filtered = rows.filter((row) => {
    if (!search.trim()) return true;
    const term = search.trim().toLowerCase();
    return (row.unitKerja ?? '').toLowerCase().includes(term) || (row.namaKetua ?? '').toLowerCase().includes(term);
  });

  const countsByStatus = rows.reduce<Record<EntryStatus, number>>(
    (counts, row) => ({ ...counts, [row.status]: counts[row.status] + 1 }),
    { draft: 0, submitted: 0, verified: 0, returned: 0 },
  );

  const columns: DataTableColumn<PimpinanUnitRow>[] = [
    { key: 'unitKerja', header: 'Unit Kerja', cell: (row) => row.unitKerja ?? '—' },
    {
      key: 'namaKetua',
      header: 'Nama Ketua',
      cell: (row) => (
        <span className="flex flex-col">
          <span>{row.namaKetua ?? '—'}</span>
          {row.periodeJabatan ? <span className="text-[13px] text-muted-foreground">{row.periodeJabatan}</span> : null}
        </span>
      ),
    },
    { key: 'pendidikanTerakhir', header: 'Pendidikan', cell: (row) => row.pendidikanTerakhir ?? '—' },
    { key: 'jabatanFungsional', header: 'Jabatan Fungsional', cell: (row) => row.jabatanFungsional ?? '—' },
    { key: 'bukti', header: 'Bukti', cell: (row) => (row.buktiCount > 0 ? `${row.buktiCount} berkas` : '—') },
    { key: 'status', header: 'Status', cell: (row) => <StatusBadge status={row.status} /> },
    {
      key: 'actions',
      header: '',
      align: 'right',
      cell: (row) => (
        <EntryRowActions
          rowLabel={row.namaKetua ?? row.unitKerja ?? 'pimpinan unit'}
          onEdit={readOnly ? undefined : () => setParam('entri', row.id)}
          onHistory={() => setParam('riwayat', `pimpinan_unit:${row.id}`)}
          onDelete={readOnly ? undefined : () => setDeleteTarget(row)}
        />
      ),
    },
  ];

  async function handleDelete() {
    if (!deleteTarget) return;
    const result = await deleteEntryAction({ entityType: 'pimpinan_unit', id: deleteTarget.id, rowVersion: deleteTarget.rowVersion });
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
        tableCode="1.A.1"
        title="Pimpinan dan Tupoksi UPPS dan PS"
        status={tableStatus}
        previewHref="/kriteria-1/pratinjau"
        addLabel="Pimpinan"
        onAdd={readOnly ? undefined : () => setParam('entri', 'baru')}
        importKey="1a1"
        importDisabled={readOnly}
      />
      <CriterionTabs tables={KRITERIA_1_TABLES} activeCode="1.A.1" />

      <div className="flex flex-col gap-4 rounded-md border border-border p-4">
        <FilterBar search={search} onSearchChange={setSearch} />

        {rows.length === 0 ? (
          <EmptyState icon={Users} message="Belum ada pimpinan untuk periode ini." actionLabel={readOnly ? undefined : 'Tambah Pimpinan'} onAction={readOnly ? undefined : () => setParam('entri', 'baru')} />
        ) : filtered.length === 0 ? (
          <EmptyState icon={Users} message="Tidak ada pimpinan yang cocok dengan pencarian." />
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
        <PimpinanUnitForm
          // Remount per row: the form's `defaultValues` are read once, so switching rows through
          // the URL would otherwise keep the previous row's values.
          key={record?.id ?? 'baru'}
          open
          record={record}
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
          onHistory={record ? () => setParam('riwayat', `pimpinan_unit:${record.id}`) : undefined}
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
