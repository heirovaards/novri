'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { MapPin } from 'lucide-react';
import { toast } from 'sonner';
import type { TableStatus } from '@shared/types/table-status.type';
import type { EntryStatus } from '@shared/types/entry-status.type';
import type { ResolvedYear } from '@shared/types/period.type';
import { deleteEntryAction } from '@backend/features/verification/actions/delete-entry.action';
import type { AsalMahasiswaRow } from '@backend/features/kriteria-2/queries/list-asal-mahasiswa.query';
import type { AsalMahasiswaDetail } from '@backend/features/kriteria-2/queries/get-asal-mahasiswa.query';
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
import { AsalMahasiswaForm } from './asal-mahasiswa-form.component';

/**
 * Kriteria 2's four pages, hardcoded here rather than read from `appRoutes`: this phase's three
 * table verticals are built in parallel against a leader who adds these exact routes to
 * `appRoutes`/`navItems` only after every vertical reports back (see
 * `biblio/scratchpad/phase-09-kriteria-2-mahasiswa/prd.md`), so no two thinkers may edit that
 * shared file. The paths match TRD §7's routing table verbatim.
 *
 * Phase 10 added 2.B.1–2.B.3; this screen is `entries.manage_all`-only already, so every one of
 * them (2.B.2 included) is always shown — no Dosen-filter needed here.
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

export type AsalMahasiswaPanelProps = {
  rows: AsalMahasiswaRow[];
  tableStatus?: TableStatus;
  /** The row `?entri=<id>` addresses, or `'baru'` for an empty form, or `null` when none is open. */
  openRecord: AsalMahasiswaDetail | 'baru' | null;
  years: ResolvedYear[];
  isKaprodi: boolean;
  readOnly: boolean;
  returnedBy: string | null;
  returnedAt: Date | null;
  /** Non-null while `?riwayat=mhs_asal:<id>` addresses one of these rows. */
  historyEntries: EntryHistoryRow[] | null;
};

export function AsalMahasiswaPanel({ rows, tableStatus, openRecord, years, isKaprodi, readOnly, returnedBy, returnedAt, historyEntries }: AsalMahasiswaPanelProps) {
  const router = useRouter();
  const [search, setSearch] = useState('');
  // A confirmation is transient and carries no state worth linking to, so it stays local; the
  // sheet and the history drawer are addressed by search param instead.
  const [deleteTarget, setDeleteTarget] = useState<AsalMahasiswaRow | null>(null);

  /** Every sub-view of this panel is addressed by search param, so it survives a refresh. */
  function setParam(key: 'entri' | 'riwayat', value: string | null) {
    const params = new URLSearchParams();
    if (value !== null) params.set(key, value);
    const query = params.toString();
    router.push(query ? `/kriteria-2/asal-mahasiswa?${query}` : '/kriteria-2/asal-mahasiswa');
  }

  const record = openRecord === 'baru' ? null : openRecord;

  const filtered = rows.filter((row) => {
    if (!search.trim()) return true;
    const term = search.trim().toLowerCase();
    return row.kategoriLabel.toLowerCase().includes(term) || (row.rincian ?? '').toLowerCase().includes(term);
  });

  const countsByStatus = rows.reduce<Record<EntryStatus, number>>(
    (counts, row) => ({ ...counts, [row.status]: counts[row.status] + 1 }),
    { draft: 0, submitted: 0, verified: 0, returned: 0 },
  );

  const columns: DataTableColumn<AsalMahasiswaRow>[] = [
    {
      key: 'kategori',
      header: 'Asal Mahasiswa',
      cell: (row) => (
        <span className="flex flex-col">
          <span>{row.kategoriLabel}</span>
          {row.rincian ? <span className="text-[13px] text-muted-foreground">{row.rincian}</span> : null}
        </span>
      ),
    },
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
          rowLabel={row.rincian ? `${row.kategoriLabel} · ${row.rincian}` : row.kategoriLabel}
          onEdit={readOnly ? undefined : () => setParam('entri', row.id)}
          onHistory={() => setParam('riwayat', `mhs_asal:${row.id}`)}
          onDelete={readOnly ? undefined : () => setDeleteTarget(row)}
        />
      ),
    },
  ];

  async function handleDelete() {
    if (!deleteTarget) return;
    const result = await deleteEntryAction({ entityType: 'mhs_asal', id: deleteTarget.id, rowVersion: deleteTarget.rowVersion });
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
        tableCode="2.A.2"
        title="Keragaman Asal Mahasiswa"
        status={tableStatus}
        previewHref="/kriteria-2/pratinjau"
        addLabel="Asal Mahasiswa"
        onAdd={readOnly ? undefined : () => setParam('entri', 'baru')}
        importKey="2a2"
        importDisabled={readOnly}
      />
      <CriterionTabs tables={KRITERIA_2_TABLES} activeCode="2.A.2" />

      <div className="flex flex-col gap-4 rounded-md border border-border p-4">
        <FilterBar search={search} onSearchChange={setSearch} />

        {rows.length === 0 ? (
          <EmptyState icon={MapPin} message="Belum ada asal mahasiswa untuk periode ini." actionLabel={readOnly ? undefined : 'Tambah Asal Mahasiswa'} onAction={readOnly ? undefined : () => setParam('entri', 'baru')} />
        ) : filtered.length === 0 ? (
          <EmptyState icon={MapPin} message="Tidak ada asal mahasiswa yang cocok dengan pencarian." />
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
        <AsalMahasiswaForm
          // Remount per row: the form's `defaultValues` are read once, so switching rows through
          // the URL would otherwise keep the previous row's values.
          key={record?.id ?? 'baru'}
          open
          record={record}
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
          onHistory={record ? () => setParam('riwayat', `mhs_asal:${record.id}`) : undefined}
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
