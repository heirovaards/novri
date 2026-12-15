'use client';

import { useState } from 'react';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { ShieldCheck } from 'lucide-react';
import { toast } from 'sonner';
import type { TableStatus } from '@shared/types/table-status.type';
import type { EntryStatus } from '@shared/types/entry-status.type';
import type { ListFilters } from '@shared/types/list-filters.type';
import type { SpmiUnitLevel } from '@shared/constants/spmi-unit-level-values';
import { deleteEntryAction } from '@backend/features/verification/actions/delete-entry.action';
import type { UnitSpmiRow } from '@backend/features/kriteria-1/queries/list-unit-spmi.query';
import type { UnitSpmiDetail } from '@backend/features/kriteria-1/queries/get-unit-spmi.query';
import type { EntryHistoryRow } from '@backend/features/audit/queries/get-entry-history.query';
import { useListFilters } from '../../../shared/hooks/use-list-filters';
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
import { UnitSpmiForm } from './unit-spmi-form.component';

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

function unitLabel(row: { level: SpmiUnitLevel | null; levelCustom: string | null }): string {
  if (!row.level) return '—';
  return row.level === 'Lainnya' ? (row.levelCustom ?? 'Lainnya') : row.level;
}

export type UnitSpmiPanelProps = {
  rows: UnitSpmiRow[];
  total: number;
  countsByStatus: Record<EntryStatus, number>;
  tableStatus?: TableStatus;
  /** The row `?entri=<id>` addresses, or `'baru'` for an empty form, or `null` when none is open. */
  openRecord: UnitSpmiDetail | 'baru' | null;
  isKaprodi: boolean;
  readOnly: boolean;
  returnedBy: string | null;
  returnedAt: Date | null;
  /** Non-null while `?riwayat=spmi_unit:<id>` addresses one of these rows. */
  historyEntries: EntryHistoryRow[] | null;
};

export function UnitSpmiPanel({ rows, total, countsByStatus, tableStatus, openRecord, isKaprodi, readOnly, returnedBy, returnedAt, historyEntries }: UnitSpmiPanelProps) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  // `list-unit-spmi.query.ts` returns the TRD §9.2 "standard recipe" `ListResult`, so this panel —
  // unlike its siblings in this feature — wires real server-side pagination through this hook
  // instead of filtering/paging `rows` on the client.
  const [filters] = useListFilters();
  // A confirmation is transient and carries no state worth linking to, so it stays local.
  const [deleteTarget, setDeleteTarget] = useState<UnitSpmiRow | null>(null);

  /**
   * Every sub-view of this panel is addressed by search param. `riwayat` sits outside
   * `ListFilters`' contract (`useListFilters`'s own setter would rebuild the query string from
   * `q`/`status`/`yearId`/`page`/`pageSize`/`entri` alone and drop it), so this merges onto the
   * hook's own parsed state the same way `useListFilters` does internally, plus whatever `riwayat`
   * already is — reading and writing the URL by hand, but with the hook's exact field set.
   */
  function setQuery(patch: Partial<Pick<ListFilters, 'q' | 'page' | 'pageSize' | 'entri'>> & { riwayat?: string | null }) {
    const { riwayat, ...filterPatch } = patch;
    const merged = { ...filters, ...filterPatch };
    const params = new URLSearchParams();
    for (const [key, value] of Object.entries(merged)) {
      if (value !== undefined && value !== '') params.set(key, String(value));
    }
    const nextRiwayat = riwayat !== undefined ? riwayat : searchParams.get('riwayat');
    if (nextRiwayat) params.set('riwayat', nextRiwayat);
    router.push(`${pathname}?${params.toString()}`);
  }

  const record = openRecord === 'baru' ? null : openRecord;
  const openRecordEvidence = record ? record.evidence : { dokumenSpmi: [], buktiCertified: [], laporanAudit: [] };

  const columns: DataTableColumn<UnitSpmiRow>[] = [
    { key: 'level', header: 'Unit SPMI', cell: (row) => unitLabel(row) },
    { key: 'nama', header: 'Nama Unit SPMI', cell: (row) => row.nama ?? '—' },
    { key: 'jumlahAuditor', header: 'Jumlah Auditor', align: 'right', cell: (row) => row.jumlahAuditor ?? '—' },
    { key: 'certified', header: 'Certified', align: 'right', cell: (row) => row.certified ?? '—' },
    { key: 'nonCertified', header: 'Non Certified', align: 'right', cell: (row) => row.nonCertified ?? '—' },
    { key: 'frekuensiPerTahun', header: 'Frekuensi/Tahun', align: 'right', cell: (row) => row.frekuensiPerTahun ?? '—' },
    { key: 'bukti', header: 'Bukti', cell: (row) => (row.evidenceCount > 0 ? `${row.evidenceCount} berkas` : '—') },
    { key: 'status', header: 'Status', cell: (row) => <StatusBadge status={row.status} /> },
    {
      key: 'actions',
      header: '',
      align: 'right',
      cell: (row) => (
        <EntryRowActions
          rowLabel={row.nama ?? unitLabel(row)}
          onEdit={readOnly ? undefined : () => setQuery({ entri: row.id })}
          onHistory={() => setQuery({ riwayat: `spmi_unit:${row.id}` })}
          onDelete={readOnly ? undefined : () => setDeleteTarget(row)}
        />
      ),
    },
  ];

  async function handleDelete() {
    if (!deleteTarget) return;
    const result = await deleteEntryAction({ entityType: 'spmi_unit', id: deleteTarget.id, rowVersion: deleteTarget.rowVersion });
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
        tableCode="1.B"
        title="Unit SPMI dan SDM"
        status={tableStatus}
        previewHref="/kriteria-1/pratinjau"
        addLabel="Unit SPMI"
        onAdd={readOnly ? undefined : () => setQuery({ entri: 'baru' })}
        importKey="1b"
        importDisabled={readOnly}
      />
      <CriterionTabs tables={KRITERIA_1_TABLES} activeCode="1.B" />

      <div className="flex flex-col gap-4 rounded-md border border-border p-4">
        <FilterBar
          search={filters.q}
          onSearchChange={(value) => setQuery({ q: value || undefined, page: 1 })}
          hasActiveFilters={Boolean(filters.q)}
          onReset={() => setQuery({ q: undefined, page: 1 })}
        />

        {rows.length === 0 && !filters.q ? (
          <EmptyState icon={ShieldCheck} message="Belum ada unit SPMI untuk periode ini." actionLabel={readOnly ? undefined : 'Tambah Unit SPMI'} onAction={readOnly ? undefined : () => setQuery({ entri: 'baru' })} />
        ) : rows.length === 0 ? (
          <EmptyState icon={ShieldCheck} message="Tidak ada unit SPMI yang cocok dengan pencarian." />
        ) : (
          <>
            <DataTable
              columns={columns}
              rows={rows}
              total={total}
              page={filters.page}
              pageSize={filters.pageSize}
              onPageChange={(page) => setQuery({ page })}
              onPageSizeChange={(pageSize) => setQuery({ pageSize, page: 1 })}
              onRowClick={readOnly ? undefined : (row) => setQuery({ entri: row.id })}
            />
            <EntryCountFooter countsByStatus={countsByStatus} />
          </>
        )}
      </div>

      {openRecord !== null ? (
        <UnitSpmiForm
          // Remount per row: the form's `defaultValues` are read once, so switching rows through
          // the URL would otherwise keep the previous row's values.
          key={record?.id ?? 'baru'}
          open
          record={record}
          initialEvidence={openRecordEvidence}
          isKaprodi={isKaprodi}
          readOnly={readOnly}
          returnedBy={returnedBy}
          returnedAt={returnedAt}
          onClose={() => setQuery({ entri: undefined })}
          onSaved={() => {
            setQuery({ entri: undefined });
            router.refresh();
          }}
          onHistory={record ? () => setQuery({ riwayat: `spmi_unit:${record.id}` }) : undefined}
        />
      ) : null}

      <HistoryDrawer open={historyEntries !== null} onOpenChange={(open) => !open && setQuery({ riwayat: null })} entries={historyEntries ?? []} />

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
