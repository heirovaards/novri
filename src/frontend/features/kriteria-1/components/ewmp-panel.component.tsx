'use client';

import { useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Calculator } from 'lucide-react';
import { toast } from 'sonner';
import type { TableStatus } from '@shared/types/table-status.type';
import type { EntryStatus } from '@shared/types/entry-status.type';
import type { FileRef } from '@shared/types/file-ref.type';
import { deleteEntryAction } from '@backend/features/verification/actions/delete-entry.action';
import type { EwmpRow } from '@backend/features/kriteria-1/queries/list-ewmp.query';
import type { EwmpDetail } from '@backend/features/kriteria-1/queries/get-ewmp.query';
import type { OwnDosenOption } from '@backend/features/kriteria-1/queries/get-own-dosen.query';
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
import { EwmpForm } from './ewmp-form.component';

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

export type EwmpPanelProps = {
  rows: EwmpRow[];
  tableStatus?: TableStatus;
  /** The row `?entri=<id>` addresses, or `'baru'` for an empty form, or `null` when none is open. */
  openRecord: EwmpDetail | 'baru' | null;
  openRecordBukti: FileRef[];
  /** The active period's TS year id, passed down to the form's DTPR picker. */
  tsYearId: string;
  /** `true` for Kaprodi/Admin Prodi (`entries.manage_all`): they get the full DTPR picker. */
  canPickDosen: boolean;
  /** The signed-in DTPR's own Dosen, when `canPickDosen` is `false`; `null` otherwise. */
  fixedDosen: OwnDosenOption | null;
  isKaprodi: boolean;
  readOnly: boolean;
  returnedBy: string | null;
  returnedAt: Date | null;
  /** Non-null while `?riwayat=ewmp:<id>` addresses one of these rows. */
  historyEntries: EntryHistoryRow[] | null;
};

export function EwmpPanel({ rows, tableStatus, openRecord, openRecordBukti, tsYearId, canPickDosen, fixedDosen, isKaprodi, readOnly, returnedBy, returnedAt, historyEntries }: EwmpPanelProps) {
  const router = useRouter();
  const [search, setSearch] = useState('');
  // A confirmation is transient and carries no state worth linking to, so it stays local; the
  // sheet and the history drawer are addressed by search param instead.
  const [deleteTarget, setDeleteTarget] = useState<EwmpRow | null>(null);

  /** Every sub-view of this panel is addressed by search param, so it survives a refresh. */
  function setParam(key: 'entri' | 'riwayat', value: string | null) {
    const params = new URLSearchParams();
    if (value !== null) params.set(key, value);
    const query = params.toString();
    router.push(query ? `/kriteria-1/ewmp?${query}` : '/kriteria-1/ewmp');
  }

  const record = openRecord === 'baru' ? null : openRecord;

  // PRD §8.8: one entry per Dosen per TS year. A DTPR fixed to themselves (`!canPickDosen`) only
  // ever sees their own row here (`listEwmpQuery`'s ownership filter), so `rows.length > 0` alone
  // already means they have one; a Kaprodi/Admin Prodi may always add more (for a Dosen not yet
  // listed). Judgment call, documented per the task brief: the picker itself re-enforces this by
  // excluding every Dosen already in `rows` (below), so this is the "no Dosen left to add" case
  // specifically for the DTPR who has nobody else to pick.
  const canAddMore = canPickDosen || rows.length === 0;

  // Excluded from the picker's search results rather than from the database query itself: PRD
  // §8.8 wants the picker to offer only DTPR who do not already have a row this TS year, and
  // `searchDosenOptionsQuery` is a shared, generic query every vertical's picker reuses — adding a
  // one-off "exclude ids" parameter to it would couple it to this table alone. Filtering client-side
  // in `EwmpForm`'s `onSearch` (fed this list) keeps that query untouched.
  const excludeDosenIds = useMemo(() => rows.map((row) => row.dosenId), [rows]);

  const filtered = rows.filter((row) => {
    if (!search.trim()) return true;
    return row.dosenNama.toLowerCase().includes(search.trim().toLowerCase());
  });

  const countsByStatus = rows.reduce<Record<EntryStatus, number>>(
    (counts, row) => ({ ...counts, [row.status]: counts[row.status] + 1 }),
    { draft: 0, submitted: 0, verified: 0, returned: 0 },
  );

  const decimalFormat = new Intl.NumberFormat('id-ID', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

  const columns: DataTableColumn<EwmpRow>[] = [
    { key: 'dosenNama', header: 'Nama DTPR', cell: (row) => row.dosenNama },
    { key: 'totalSks', header: 'Total SKS', align: 'right', cell: (row) => (row.totalSks === null ? '—' : decimalFormat.format(row.totalSks)) },
    { key: 'bukti', header: 'Bukti', cell: (row) => (row.buktiCount > 0 ? `${row.buktiCount} berkas` : '—') },
    { key: 'status', header: 'Status', cell: (row) => <StatusBadge status={row.status} /> },
    {
      key: 'actions',
      header: '',
      align: 'right',
      cell: (row) => (
        <EntryRowActions
          rowLabel={row.dosenNama}
          onEdit={readOnly ? undefined : () => setParam('entri', row.id)}
          onHistory={() => setParam('riwayat', `ewmp:${row.id}`)}
          onDelete={readOnly ? undefined : () => setDeleteTarget(row)}
        />
      ),
    },
  ];

  async function handleDelete() {
    if (!deleteTarget) return;
    const result = await deleteEntryAction({ entityType: 'ewmp', id: deleteTarget.id, rowVersion: deleteTarget.rowVersion });
    if (result.ok) {
      toast.success('Entri dihapus.');
      setDeleteTarget(null);
      router.refresh();
      return;
    }
    toast.error(result.message);
  }

  const canAdd = !readOnly && canAddMore;

  return (
    <div>
      <TableWorkHeader
        tableCode="1.A.4"
        title="Rata-rata Beban DTPR per semester (EWMP) pada TS"
        status={tableStatus}
        previewHref="/kriteria-1/pratinjau"
        addLabel="EWMP"
        onAdd={canAdd ? () => setParam('entri', 'baru') : undefined}
        importKey="1a4"
        importDisabled={readOnly}
      />
      <CriterionTabs tables={KRITERIA_1_TABLES} activeCode="1.A.4" />

      <div className="flex flex-col gap-4 rounded-md border border-border p-4">
        <FilterBar search={search} onSearchChange={setSearch} />

        {rows.length === 0 ? (
          <EmptyState icon={Calculator} message="Belum ada EWMP untuk periode ini." actionLabel={canAdd ? 'Tambah EWMP' : undefined} onAction={canAdd ? () => setParam('entri', 'baru') : undefined} />
        ) : filtered.length === 0 ? (
          <EmptyState icon={Calculator} message="Tidak ada DTPR yang cocok dengan pencarian." />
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
        <EwmpForm
          // Remount per row: the form's `defaultValues` are read once, so switching rows through
          // the URL would otherwise keep the previous row's values.
          key={record?.id ?? 'baru'}
          open
          record={record}
          tsYearId={tsYearId}
          canPickDosen={canPickDosen}
          fixedDosen={fixedDosen}
          excludeDosenIds={excludeDosenIds}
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
          onHistory={record ? () => setParam('riwayat', `ewmp:${record.id}`) : undefined}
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
