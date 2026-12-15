'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { HeartHandshake } from 'lucide-react';
import { toast } from 'sonner';
import { formatRupiahJuta } from '@shared/format/format-rupiah-juta';
import type { TableStatus } from '@shared/types/table-status.type';
import type { EntryStatus } from '@shared/types/entry-status.type';
import type { FileRef } from '@shared/types/file-ref.type';
import type { ResolvedYear } from '@shared/types/period.type';
import { deleteEntryAction } from '@backend/features/verification/actions/delete-entry.action';
import type { PkmRow } from '@backend/features/kriteria-4/queries/list-pkm.query';
import type { PkmDetail } from '@backend/features/kriteria-4/queries/get-pkm.query';
import type { LinkedOutputRow } from '@backend/features/tridharma/queries/list-linked-outputs.query';
import type { OwnDosenOption } from '@backend/features/kriteria-1/queries/get-own-dosen.query';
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
import { PkmForm } from './pkm-form.component';

const LINGKUP_LABEL: Record<'L' | 'N' | 'I', string> = { L: 'L', N: 'N', I: 'I' };

function money(amount: number | null): string {
  return amount === null ? '—' : formatRupiahJuta(amount);
}

export type PkmWorkPanelProps = {
  rows: PkmRow[];
  tableStatus?: TableStatus;
  /** The row `?entri=<id>` addresses, or `'baru'` for an empty form, or `null` when none is open. */
  openRecord: PkmDetail | 'baru' | null;
  openRecordLinkedOutputs: LinkedOutputRow[];
  openRecordBukti: FileRef[];
  years: ResolvedYear[];
  jenisHibahOptions: RefOptionPickerItem[];
  /** `true` for Kaprodi/Admin Prodi (`entries.manage_all`): they get the full Ketua picker. */
  canPickDosen: boolean;
  /** The signed-in DTPR's own Dosen, when `canPickDosen` is `false`; `null` otherwise. */
  fixedDosen: OwnDosenOption | null;
  isKaprodi: boolean;
  readOnly: boolean;
  returnedBy: string | null;
  returnedAt: Date | null;
  /** Non-null while `?riwayat=tridharma:<id>` addresses one of these rows. */
  historyEntries: EntryHistoryRow[] | null;
  /** This phase's Kriteria 4 tabs, filtered per caller by `Table4a2PkmScreen`. */
  tabs: CriterionTab[];
};

/**
 * The 4.A.2 PkM list + sheet (PRD §8.28) — the `kind: 'pkm'` twin of `PenelitianWorkPanel`. Not
 * listed in TRD §7.10's own file inventory: the "client-wrapper per interactive screen" pattern
 * every other table's work screen already follows (`PenelitianWorkPanel`,
 * `PrasaranaWorkPanel`), added here the same way, not a deviation to flag.
 */
export function PkmWorkPanel({
  rows,
  tableStatus,
  openRecord,
  openRecordLinkedOutputs,
  openRecordBukti,
  years,
  jenisHibahOptions,
  canPickDosen,
  fixedDosen,
  isKaprodi,
  readOnly,
  returnedBy,
  returnedAt,
  historyEntries,
  tabs,
}: PkmWorkPanelProps) {
  const router = useRouter();
  const [search, setSearch] = useState('');
  const [deleteTarget, setDeleteTarget] = useState<PkmRow | null>(null);

  /** Every sub-view of this panel is addressed by search param, so it survives a refresh. */
  function setParam(key: 'entri' | 'riwayat', value: string | null) {
    const params = new URLSearchParams();
    if (value !== null) params.set(key, value);
    const query = params.toString();
    router.push(query ? `/kriteria-4/pkm?${query}` : '/kriteria-4/pkm');
  }

  const record = openRecord === 'baru' ? null : openRecord;

  const filtered = rows.filter((row) => {
    if (!search.trim()) return true;
    const term = search.trim().toLowerCase();
    return row.judul.toLowerCase().includes(term) || row.ketuaNama.toLowerCase().includes(term);
  });

  const countsByStatus = rows.reduce<Record<EntryStatus, number>>(
    (counts, row) => ({ ...counts, [row.status]: counts[row.status] + 1 }),
    { draft: 0, submitted: 0, verified: 0, returned: 0 },
  );

  const columns: DataTableColumn<PkmRow>[] = [
    { key: 'ketuaNama', header: 'Nama DTPR (Sebagai Ketua PkM)', cell: (row) => row.ketuaNama },
    { key: 'judul', header: 'Judul PkM', cell: (row) => row.judul },
    { key: 'mahasiswaCount', header: 'Jml. Mahasiswa', align: 'right', cell: (row) => row.mahasiswaCount },
    { key: 'jenisHibah', header: 'Jenis Hibah PkM', cell: (row) => row.jenisHibahLabel ?? '—' },
    { key: 'sumber', header: 'Sumber Dana', cell: (row) => (row.sumberLingkup ? LINGKUP_LABEL[row.sumberLingkup] : '—') },
    { key: 'durasi', header: 'Durasi (th)', align: 'right', cell: (row) => row.durasiTahun ?? '—' },
    { key: 'ts2', header: 'TS-2', align: 'right', cell: (row) => money(row.ts2) },
    { key: 'ts1', header: 'TS-1', align: 'right', cell: (row) => money(row.ts1) },
    { key: 'ts', header: 'TS', align: 'right', cell: (row) => money(row.ts) },
    { key: 'bukti', header: 'Bukti', cell: (row) => (row.evidenceCount > 0 ? `${row.evidenceCount} berkas` : '—') },
    { key: 'status', header: 'Status', cell: (row) => <StatusBadge status={row.status} /> },
    {
      key: 'actions',
      header: '',
      align: 'right',
      cell: (row) => (
        <EntryRowActions
          rowLabel={row.judul}
          onEdit={readOnly ? undefined : () => setParam('entri', row.id)}
          onHistory={() => setParam('riwayat', `tridharma:${row.id}`)}
          onDelete={readOnly ? undefined : () => setDeleteTarget(row)}
        />
      ),
    },
  ];

  async function handleDelete() {
    if (!deleteTarget) return;
    const result = await deleteEntryAction({ entityType: 'tridharma', id: deleteTarget.id, rowVersion: deleteTarget.rowVersion });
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
        tableCode="4.A.2"
        title="PkM DTPR, Hibah dan Pembiayaan PkM"
        status={tableStatus}
        previewHref="/kriteria-4/pratinjau"
        addLabel="PkM"
        onAdd={readOnly ? undefined : () => setParam('entri', 'baru')}
        importKey="4a2"
        importDisabled={readOnly}
      />
      <CriterionTabs tables={tabs} activeCode="4.A.2" />

      <div className="flex flex-col gap-4 rounded-md border border-border p-4">
        <FilterBar search={search} onSearchChange={setSearch} />

        {rows.length === 0 ? (
          <EmptyState icon={HeartHandshake} message="Belum ada PkM untuk periode ini." actionLabel={readOnly ? undefined : 'Tambah PkM'} onAction={readOnly ? undefined : () => setParam('entri', 'baru')} />
        ) : filtered.length === 0 ? (
          <EmptyState icon={HeartHandshake} message="Tidak ada PkM yang cocok dengan pencarian." />
        ) : (
          <>
            <DataTable columns={columns} rows={filtered} total={filtered.length} page={1} pageSize={25} onPageChange={() => {}} onPageSizeChange={() => {}} onRowClick={readOnly ? undefined : (row) => setParam('entri', row.id)} />
            <EntryCountFooter countsByStatus={countsByStatus} />
          </>
        )}
      </div>

      {openRecord !== null ? (
        <PkmForm
          // Remount per row: the form's `defaultValues` are read once, so switching rows through
          // the URL would otherwise keep the previous row's values.
          key={record?.id ?? 'baru'}
          open
          record={record}
          linkedOutputs={openRecordLinkedOutputs}
          years={years}
          jenisHibahOptions={jenisHibahOptions}
          initialBukti={openRecordBukti}
          canPickDosen={canPickDosen}
          fixedDosen={fixedDosen}
          isKaprodi={isKaprodi}
          readOnly={readOnly}
          returnedBy={returnedBy}
          returnedAt={returnedAt}
          onClose={() => setParam('entri', null)}
          onSaved={() => {
            setParam('entri', null);
            router.refresh();
          }}
          onHistory={record ? () => setParam('riwayat', `tridharma:${record.id}`) : undefined}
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
