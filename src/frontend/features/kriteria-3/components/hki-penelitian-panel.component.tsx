'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Award } from 'lucide-react';
import { toast } from 'sonner';
import type { TableStatus } from '@shared/types/table-status.type';
import type { EntryStatus } from '@shared/types/entry-status.type';
import type { FileRef } from '@shared/types/file-ref.type';
import type { ResolvedYear } from '@shared/types/period.type';
import { deleteEntryAction } from '@backend/features/verification/actions/delete-entry.action';
import type { HkiPenelitianRow } from '@backend/features/kriteria-3/queries/list-hki-penelitian.query';
import type { HkiPenelitianDetail } from '@backend/features/kriteria-3/queries/get-hki-penelitian.query';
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
import { TsChip } from '../../../shared/components/lkps/ts-chip.component';
import { CriterionTabs } from '../../../shared/components/layout/criterion-tabs.component';
import type { CriterionTab } from '../../../shared/components/layout/criterion-tabs.component';
import { HkiPenelitianForm } from './hki-penelitian-form.component';

export type HkiPenelitianPanelProps = {
  rows: HkiPenelitianRow[];
  tableStatus?: TableStatus;
  /** The row `?entri=<id>` addresses, or `'baru'` for an empty form, or `null` when none is open. */
  openRecord: HkiPenelitianDetail | 'baru' | null;
  openRecordBukti: FileRef[];
  /** The active period's TS-2/TS-1/TS years, for the Tahun Perolehan picker and column chip. */
  years: ResolvedYear[];
  jenisHkiOptions: RefOptionPickerItem[];
  /** `true` for Kaprodi/Admin Prodi (`entries.manage_all`): they get the full DTPR picker. */
  canPickDosen: boolean;
  /** The signed-in DTPR's own Dosen, when `canPickDosen` is `false`; `null` otherwise. */
  fixedDosen: OwnDosenOption | null;
  isKaprodi: boolean;
  readOnly: boolean;
  returnedBy: string | null;
  returnedAt: Date | null;
  /** Non-null while `?riwayat=hki:<id>` addresses one of these rows. */
  historyEntries: EntryHistoryRow[] | null;
  /** This screen's own criterion tabs, already filtered for the caller (DESIGN §7.3). */
  tabs: CriterionTab[];
};

export function HkiPenelitianPanel({
  rows,
  tableStatus,
  openRecord,
  openRecordBukti,
  years,
  jenisHkiOptions,
  canPickDosen,
  fixedDosen,
  isKaprodi,
  readOnly,
  returnedBy,
  returnedAt,
  historyEntries,
  tabs,
}: HkiPenelitianPanelProps) {
  const router = useRouter();
  const [search, setSearch] = useState('');
  // A confirmation is transient and carries no state worth linking to, so it stays local; the
  // sheet and the history drawer are addressed by search param instead.
  const [deleteTarget, setDeleteTarget] = useState<HkiPenelitianRow | null>(null);

  /** Every sub-view of this panel is addressed by search param, so it survives a refresh. */
  function setParam(key: 'entri' | 'riwayat', value: string | null) {
    const params = new URLSearchParams();
    if (value !== null) params.set(key, value);
    const query = params.toString();
    router.push(query ? `/kriteria-3/hki-penelitian?${query}` : '/kriteria-3/hki-penelitian');
  }

  const record = openRecord === 'baru' ? null : openRecord;
  const yearById = new Map(years.map((year) => [year.id, year]));

  const filtered = rows.filter((row) => {
    if (!search.trim()) return true;
    const term = search.trim().toLowerCase();
    return row.dosenNama.toLowerCase().includes(term) || (row.judul ?? '').toLowerCase().includes(term);
  });

  const countsByStatus = rows.reduce<Record<EntryStatus, number>>(
    (counts, row) => ({ ...counts, [row.status]: counts[row.status] + 1 }),
    { draft: 0, submitted: 0, verified: 0, returned: 0 },
  );

  const columns: DataTableColumn<HkiPenelitianRow>[] = [
    {
      key: 'judul',
      header: 'Judul',
      cell: (row) => (
        <div className="flex flex-col">
          <span>{row.judul ?? '—'}</span>
          <span className="text-xs text-muted-foreground">{row.dosenNama}</span>
        </div>
      ),
    },
    { key: 'jenisLabel', header: 'Jenis HKI', cell: (row) => row.jenisLabel ?? '—' },
    { key: 'tahun', header: 'Tahun', cell: (row) => (row.academicYearId && yearById.get(row.academicYearId) ? <TsChip year={yearById.get(row.academicYearId)!} /> : '—') },
    { key: 'bukti', header: 'Bukti', cell: (row) => (row.buktiCount > 0 ? `${row.buktiCount} berkas` : '—') },
    { key: 'status', header: 'Status', cell: (row) => <StatusBadge status={row.status} /> },
    {
      key: 'actions',
      header: '',
      align: 'right',
      cell: (row) => (
        <EntryRowActions
          rowLabel={row.judul ?? 'HKI'}
          onEdit={readOnly ? undefined : () => setParam('entri', row.id)}
          onHistory={() => setParam('riwayat', `hki:${row.id}`)}
          onDelete={readOnly ? undefined : () => setDeleteTarget(row)}
        />
      ),
    },
  ];

  async function handleDelete() {
    if (!deleteTarget) return;
    const result = await deleteEntryAction({ entityType: 'hki', id: deleteTarget.id, rowVersion: deleteTarget.rowVersion });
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
        tableCode="3.C.3"
        title="Perolehan HKI (Granted)"
        status={tableStatus}
        previewHref="/kriteria-3/pratinjau"
        addLabel="HKI"
        onAdd={canAdd ? () => setParam('entri', 'baru') : undefined}
        importKey="3c3"
        importDisabled={readOnly}
      />
      <CriterionTabs tables={tabs} activeCode="3.C.3" />

      <div className="flex flex-col gap-4 rounded-md border border-border p-4">
        {!canPickDosen ? <p className="text-[13px] leading-[19px] text-muted-foreground">Menampilkan entri milik Anda.</p> : null}
        <FilterBar search={search} onSearchChange={setSearch} />

        {rows.length === 0 ? (
          <EmptyState icon={Award} message="Belum ada HKI untuk periode ini." actionLabel={canAdd ? 'Tambah HKI' : undefined} onAction={canAdd ? () => setParam('entri', 'baru') : undefined} />
        ) : filtered.length === 0 ? (
          <EmptyState icon={Award} message="Tidak ada HKI yang cocok dengan pencarian." />
        ) : (
          <>
            <DataTable columns={columns} rows={filtered} total={filtered.length} page={1} pageSize={25} onPageChange={() => {}} onPageSizeChange={() => {}} onRowClick={readOnly ? undefined : (row) => setParam('entri', row.id)} />
            <EntryCountFooter countsByStatus={countsByStatus} />
          </>
        )}
      </div>

      {openRecord !== null ? (
        <HkiPenelitianForm
          // Remount per row: the form's `defaultValues` are read once, so switching rows through
          // the URL would otherwise keep the previous row's values.
          key={record?.id ?? 'baru'}
          open
          record={record}
          years={years}
          jenisHkiOptions={jenisHkiOptions}
          canPickDosen={canPickDosen}
          fixedDosen={fixedDosen}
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
          onHistory={record ? () => setParam('riwayat', `hki:${record.id}`) : undefined}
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
