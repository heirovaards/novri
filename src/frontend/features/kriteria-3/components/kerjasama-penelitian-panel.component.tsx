'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Handshake } from 'lucide-react';
import { toast } from 'sonner';
import { formatRupiahJuta } from '@shared/format/format-rupiah-juta';
import type { TableStatus } from '@shared/types/table-status.type';
import type { EntryStatus } from '@shared/types/entry-status.type';
import type { FileRef } from '@shared/types/file-ref.type';
import type { ResolvedYear } from '@shared/types/period.type';
import { deleteEntryAction } from '@backend/features/verification/actions/delete-entry.action';
import type { KerjasamaPenelitianRow } from '@backend/features/kriteria-3/queries/list-kerjasama-penelitian.query';
import type { KerjasamaPenelitianDetail } from '@backend/features/kriteria-3/queries/get-kerjasama-penelitian.query';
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
import { KerjasamaPenelitianForm } from './kerjasama-penelitian-form.component';

const LINGKUP_LABEL: Record<'L' | 'N' | 'I', string> = { L: 'L', N: 'N', I: 'I' };

function money(amount: number): string {
  return amount === 0 ? '—' : formatRupiahJuta(amount);
}

export type KerjasamaPenelitianPanelProps = {
  rows: KerjasamaPenelitianRow[];
  tableStatus?: TableStatus;
  /** The row `?entri=<id>` addresses, or `'baru'` for an empty form, or `null` when none is open. */
  openRecord: KerjasamaPenelitianDetail | 'baru' | null;
  openRecordBukti: FileRef[];
  years: ResolvedYear[];
  mitraJenisOptions: RefOptionPickerItem[];
  /** `true` for Kaprodi/Admin Prodi (`entries.manage_all`): they get the full Penanggung Jawab picker. */
  canPickDosen: boolean;
  /** The signed-in DTPR's own Dosen, when `canPickDosen` is `false`; `null` otherwise. */
  fixedDosen: OwnDosenOption | null;
  /** `true` for Kaprodi/Admin Prodi (`master.manage`) — see `KerjasamaPenelitianForm`'s own doc comment on why this is a separate flag from `canPickDosen`. */
  canCreateMitra: boolean;
  isKaprodi: boolean;
  readOnly: boolean;
  returnedBy: string | null;
  returnedAt: Date | null;
  /** Non-null while `?riwayat=kerjasama:<id>` addresses one of these rows. */
  historyEntries: EntryHistoryRow[] | null;
  /** This phase's Kriteria 3 tabs, filtered per caller by `Table3c1KerjasamaPenelitianScreen`. */
  tabs: CriterionTab[];
};

/** The 3.C.1 Kerjasama Penelitian list + sheet (PRD §8.24). */
export function KerjasamaPenelitianPanel({
  rows,
  tableStatus,
  openRecord,
  openRecordBukti,
  years,
  mitraJenisOptions,
  canPickDosen,
  fixedDosen,
  canCreateMitra,
  isKaprodi,
  readOnly,
  returnedBy,
  returnedAt,
  historyEntries,
  tabs,
}: KerjasamaPenelitianPanelProps) {
  const router = useRouter();
  const [search, setSearch] = useState('');
  const [deleteTarget, setDeleteTarget] = useState<KerjasamaPenelitianRow | null>(null);

  /** Every sub-view of this panel is addressed by search param, so it survives a refresh. */
  function setParam(key: 'entri' | 'riwayat', value: string | null) {
    const params = new URLSearchParams();
    if (value !== null) params.set(key, value);
    const query = params.toString();
    router.push(query ? `/kriteria-3/kerjasama-penelitian?${query}` : '/kriteria-3/kerjasama-penelitian');
  }

  const record = openRecord === 'baru' ? null : openRecord;

  const filtered = rows.filter((row) => {
    if (!search.trim()) return true;
    const term = search.trim().toLowerCase();
    return row.judul.toLowerCase().includes(term) || row.mitraNama.toLowerCase().includes(term);
  });

  const countsByStatus = rows.reduce<Record<EntryStatus, number>>(
    (counts, row) => ({ ...counts, [row.status]: counts[row.status] + 1 }),
    { draft: 0, submitted: 0, verified: 0, returned: 0 },
  );

  const columns: DataTableColumn<KerjasamaPenelitianRow>[] = [
    {
      key: 'judul',
      header: 'Judul Kerjasama',
      cell: (row) => (
        <div className="flex flex-col">
          <span>{row.judul}</span>
          <span className="text-xs text-muted-foreground">{row.mitraNama}</span>
        </div>
      ),
    },
    { key: 'sumber', header: 'Sumber', cell: (row) => (row.sumberLingkup ? LINGKUP_LABEL[row.sumberLingkup] : '—') },
    { key: 'durasi', header: 'Durasi (th)', align: 'right', cell: (row) => row.durasiTahun ?? '—' },
    { key: 'dana', header: 'Dana', align: 'right', cell: (row) => money(row.danaTotal) },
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
          onHistory={() => setParam('riwayat', `kerjasama:${row.id}`)}
          onDelete={readOnly ? undefined : () => setDeleteTarget(row)}
        />
      ),
    },
  ];

  async function handleDelete() {
    if (!deleteTarget) return;
    const result = await deleteEntryAction({ entityType: 'kerjasama', id: deleteTarget.id, rowVersion: deleteTarget.rowVersion });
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
        tableCode="3.C.1"
        title="Kerjasama Penelitian"
        status={tableStatus}
        previewHref="/kriteria-3/pratinjau"
        addLabel="Kerjasama"
        onAdd={readOnly ? undefined : () => setParam('entri', 'baru')}
        importKey="3c1"
        importDisabled={readOnly}
      />
      <CriterionTabs tables={tabs} activeCode="3.C.1" />

      <div className="flex flex-col gap-4 rounded-md border border-border p-4">
        <FilterBar search={search} onSearchChange={setSearch} />

        {rows.length === 0 ? (
          <EmptyState icon={Handshake} message="Belum ada kerjasama untuk periode ini." actionLabel={readOnly ? undefined : 'Tambah Kerjasama'} onAction={readOnly ? undefined : () => setParam('entri', 'baru')} />
        ) : filtered.length === 0 ? (
          <EmptyState icon={Handshake} message="Tidak ada kerjasama yang cocok dengan pencarian." />
        ) : (
          <>
            <DataTable columns={columns} rows={filtered} total={filtered.length} page={1} pageSize={25} onPageChange={() => {}} onPageSizeChange={() => {}} onRowClick={readOnly ? undefined : (row) => setParam('entri', row.id)} />
            <EntryCountFooter countsByStatus={countsByStatus} />
          </>
        )}
      </div>

      {openRecord !== null ? (
        <KerjasamaPenelitianForm
          // Remount per row: the form's `defaultValues` are read once, so switching rows through
          // the URL would otherwise keep the previous row's values.
          key={record?.id ?? 'baru'}
          open
          record={record}
          years={years}
          mitraJenisOptions={mitraJenisOptions}
          initialBukti={openRecordBukti}
          canPickDosen={canPickDosen}
          fixedDosen={fixedDosen}
          canCreateMitra={canCreateMitra}
          isKaprodi={isKaprodi}
          readOnly={readOnly}
          returnedBy={returnedBy}
          returnedAt={returnedAt}
          onClose={() => setParam('entri', null)}
          onSaved={() => {
            setParam('entri', null);
            router.refresh();
          }}
          onHistory={record ? () => setParam('riwayat', `kerjasama:${record.id}`) : undefined}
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
