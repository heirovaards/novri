'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Award } from 'lucide-react';
import { toast } from 'sonner';
import type { TableStatus } from '@shared/types/table-status.type';
import type { EntryStatus } from '@shared/types/entry-status.type';
import type { ResolvedYear } from '@shared/types/period.type';
import { deleteEntryAction } from '@backend/features/verification/actions/delete-entry.action';
import type { RekognisiLulusanRow } from '@backend/features/kriteria-2/queries/list-rekognisi-lulusan.query';
import type { RekognisiLulusanDetail } from '@backend/features/kriteria-2/queries/get-rekognisi-lulusan.query';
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
import { RekognisiLulusanForm } from './rekognisi-lulusan-form.component';

/**
 * Kriteria 2's pages built so far, hardcoded here rather than read from `appRoutes` — this
 * phase's four table verticals are built in parallel against a leader who adds these exact
 * routes to `appRoutes`/`navItems` only after every vertical reports back (see
 * `biblio/scratchpad/phase-09-kriteria-2-mahasiswa/prd.md`), so no two thinkers may edit that
 * shared file. Lists only what already exists plus this screen's own tab — the leader
 * reconciles `KRITERIA_2_TABLES` across all eleven kriteria-2 screens in this phase's item 3,
 * same precedent `AsalMahasiswaPanel` set.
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

export type RekognisiLulusanPanelProps = {
  rows: RekognisiLulusanRow[];
  tableStatus?: TableStatus;
  /** The row `?entri=<id>` addresses, or `'baru'` for an empty form, or `null` when none is open. */
  openRecord: RekognisiLulusanDetail | 'baru' | null;
  sumberRekognisiOptions: RefOptionPickerItem[];
  years: ResolvedYear[];
  isKaprodi: boolean;
  readOnly: boolean;
  returnedBy: string | null;
  returnedAt: Date | null;
  /** Non-null while `?riwayat=rekognisi:<id>` addresses one of these rows. */
  historyEntries: EntryHistoryRow[] | null;
};

export function RekognisiLulusanPanel({
  rows,
  tableStatus,
  openRecord,
  sumberRekognisiOptions,
  years,
  isKaprodi,
  readOnly,
  returnedBy,
  returnedAt,
  historyEntries,
}: RekognisiLulusanPanelProps) {
  const router = useRouter();
  const [search, setSearch] = useState('');
  // A confirmation is transient and carries no state worth linking to, so it stays local; the
  // sheet and the history drawer are addressed by search param instead.
  const [deleteTarget, setDeleteTarget] = useState<RekognisiLulusanRow | null>(null);

  /** Every sub-view of this panel is addressed by search param, so it survives a refresh. */
  function setParam(key: 'entri' | 'riwayat', value: string | null) {
    const params = new URLSearchParams();
    if (value !== null) params.set(key, value);
    const query = params.toString();
    router.push(query ? `/kriteria-2/rekognisi-lulusan?${query}` : '/kriteria-2/rekognisi-lulusan');
  }

  const record = openRecord === 'baru' ? null : openRecord;

  const filtered = rows.filter((row) => {
    if (!search.trim()) return true;
    const needle = search.trim().toLowerCase();
    return row.sumberLabel.toLowerCase().includes(needle) || (row.jenisPengakuan ?? '').toLowerCase().includes(needle);
  });

  const countsByStatus = rows.reduce<Record<EntryStatus, number>>(
    (counts, row) => ({ ...counts, [row.status]: counts[row.status] + 1 }),
    { draft: 0, submitted: 0, verified: 0, returned: 0 },
  );

  const columns: DataTableColumn<RekognisiLulusanRow>[] = [
    { key: 'sumberLabel', header: 'Sumber Rekognisi', cell: (row) => row.sumberLabel },
    { key: 'jenisPengakuan', header: 'Jenis Pengakuan', cell: (row) => row.jenisPengakuan ?? '—' },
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
          rowLabel={row.sumberLabel}
          onEdit={readOnly ? undefined : () => setParam('entri', row.id)}
          onHistory={() => setParam('riwayat', `rekognisi:${row.id}`)}
          onDelete={readOnly ? undefined : () => setDeleteTarget(row)}
        />
      ),
    },
  ];

  async function handleDelete() {
    if (!deleteTarget) return;
    const result = await deleteEntryAction({ entityType: 'rekognisi', id: deleteTarget.id, rowVersion: deleteTarget.rowVersion });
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
        tableCode="2.D"
        title="Rekognisi dan Apresiasi Kompetensi Lulusan"
        status={tableStatus}
        previewHref="/kriteria-2/pratinjau"
        addLabel="Rekognisi"
        onAdd={readOnly ? undefined : () => setParam('entri', 'baru')}
        importKey="2d"
        importDisabled={readOnly}
      />
      <CriterionTabs tables={KRITERIA_2_TABLES} activeCode="2.D" />

      <div className="flex flex-col gap-4 rounded-md border border-border p-4">
        <FilterBar search={search} onSearchChange={setSearch} />

        {rows.length === 0 ? (
          <EmptyState icon={Award} message="Belum ada rekognisi lulusan untuk periode ini." actionLabel={readOnly ? undefined : 'Tambah Rekognisi'} onAction={readOnly ? undefined : () => setParam('entri', 'baru')} />
        ) : filtered.length === 0 ? (
          <EmptyState icon={Award} message="Tidak ada rekognisi yang cocok dengan pencarian." />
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
        <RekognisiLulusanForm
          // Remount per row: the form's `defaultValues` are read once, so switching rows through
          // the URL would otherwise keep the previous row's values.
          key={record?.id ?? 'baru'}
          open
          record={record}
          sumberRekognisiOptions={sumberRekognisiOptions}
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
          onHistory={record ? () => setParam('riwayat', `rekognisi:${record.id}`) : undefined}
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
