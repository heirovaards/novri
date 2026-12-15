'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { GraduationCap } from 'lucide-react';
import { toast } from 'sonner';
import type { TableStatus } from '@shared/types/table-status.type';
import type { EntryStatus } from '@shared/types/entry-status.type';
import type { FileRef } from '@shared/types/file-ref.type';
import type { ResolvedYear } from '@shared/types/period.type';
import { deleteEntryAction } from '@backend/features/verification/actions/delete-entry.action';
import type { PengembanganDtprRow } from '@backend/features/kriteria-3/queries/list-pengembangan-dtpr.query';
import type { PengembanganDtprDetail } from '@backend/features/kriteria-3/queries/get-pengembangan-dtpr.query';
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
import { PengembanganDtprForm } from './pengembangan-dtpr-form.component';

export type PengembanganDtprPanelProps = {
  rows: PengembanganDtprRow[];
  tableStatus?: TableStatus;
  /** The row `?entri=<id>` addresses, or `'baru'` for an empty form, or `null` when none is open. */
  openRecord: PengembanganDtprDetail | 'baru' | null;
  openRecordBukti: FileRef[];
  /** The active period's TS-2..TS years, passed down to the form's Tahun Akademik picker. */
  years: ResolvedYear[];
  jenisOptions: RefOptionPickerItem[];
  /** `true` for Kaprodi/Admin Prodi (`entries.manage_all`): they get the full DTPR picker. */
  canPickDosen: boolean;
  /** The signed-in DTPR's own Dosen, when `canPickDosen` is `false`; `null` otherwise. */
  fixedDosen: OwnDosenOption | null;
  isKaprodi: boolean;
  readOnly: boolean;
  returnedBy: string | null;
  returnedAt: Date | null;
  /** Non-null while `?riwayat=pengembangan_dtpr:<id>` addresses one of these rows. */
  historyEntries: EntryHistoryRow[] | null;
  /** This phase's Kriteria 3 tabs, filtered per caller by `Table3a3PengembanganDtprScreen`. */
  tabs: CriterionTab[];
};

/**
 * The 3.A.3 Pengembangan DTPR list + sheet (PRD §8.23), the client half of
 * `Table3a3PengembanganDtprScreen` (server) per the `server_client_component_split` book — same
 * split every work screen in this codebase uses (`EwmpPanel`, `PenelitianWorkPanel`).
 *
 * Unlike EWMP's one-row-per-DTPR-per-year cap, a DTPR may hold several rows here (different
 * Jenis, different years), matching PRD §8.23's "many rows per DTPR" shape — so there is no
 * `canAddMore`/`excludeDosenIds` restriction on the add button or the picker.
 */
export function PengembanganDtprPanel({
  rows,
  tableStatus,
  openRecord,
  openRecordBukti,
  years,
  jenisOptions,
  canPickDosen,
  fixedDosen,
  isKaprodi,
  readOnly,
  returnedBy,
  returnedAt,
  historyEntries,
  tabs,
}: PengembanganDtprPanelProps) {
  const router = useRouter();
  const [search, setSearch] = useState('');
  const [deleteTarget, setDeleteTarget] = useState<PengembanganDtprRow | null>(null);

  /** Every sub-view of this panel is addressed by search param, so it survives a refresh. */
  function setParam(key: 'entri' | 'riwayat', value: string | null) {
    const params = new URLSearchParams();
    if (value !== null) params.set(key, value);
    const query = params.toString();
    router.push(query ? `/kriteria-3/pengembangan-dtpr?${query}` : '/kriteria-3/pengembangan-dtpr');
  }

  const record = openRecord === 'baru' ? null : openRecord;

  const filtered = rows.filter((row) => {
    if (!search.trim()) return true;
    const term = search.trim().toLowerCase();
    return row.dosenNama.toLowerCase().includes(term) || (row.jenisLabel ?? '').toLowerCase().includes(term);
  });

  const countsByStatus = rows.reduce<Record<EntryStatus, number>>(
    (counts, row) => ({ ...counts, [row.status]: counts[row.status] + 1 }),
    { draft: 0, submitted: 0, verified: 0, returned: 0 },
  );

  const columns: DataTableColumn<PengembanganDtprRow>[] = [
    { key: 'dosenNama', header: 'Nama DTPR', cell: (row) => row.dosenNama },
    { key: 'jenis', header: 'Jenis Pengembangan', cell: (row) => row.jenisLabel ?? '—' },
    { key: 'tahun', header: 'Tahun', cell: (row) => <TsChip year={row.year} /> },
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
          onHistory={() => setParam('riwayat', `pengembangan_dtpr:${row.id}`)}
          onDelete={readOnly ? undefined : () => setDeleteTarget(row)}
        />
      ),
    },
  ];

  async function handleDelete() {
    if (!deleteTarget) return;
    const result = await deleteEntryAction({ entityType: 'pengembangan_dtpr', id: deleteTarget.id, rowVersion: deleteTarget.rowVersion });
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
        tableCode="3.A.3"
        title="Pengembangan DTPR di Bidang Penelitian"
        status={tableStatus}
        previewHref="/kriteria-3/pratinjau"
        addLabel="Pengembangan"
        onAdd={canAdd ? () => setParam('entri', 'baru') : undefined}
        importKey="3a3"
        importDisabled={readOnly}
      />
      <CriterionTabs tables={tabs} activeCode="3.A.3" />

      <div className="flex flex-col gap-4 rounded-md border border-border p-4">
        <FilterBar search={search} onSearchChange={setSearch} />

        {rows.length === 0 ? (
          <EmptyState icon={GraduationCap} message="Belum ada pengembangan DTPR untuk periode ini." actionLabel={canAdd ? 'Tambah Pengembangan' : undefined} onAction={canAdd ? () => setParam('entri', 'baru') : undefined} />
        ) : filtered.length === 0 ? (
          <EmptyState icon={GraduationCap} message="Tidak ada entri yang cocok dengan pencarian." />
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
        <PengembanganDtprForm
          // Remount per row: the form's `defaultValues` are read once, so switching rows through
          // the URL would otherwise keep the previous row's values.
          key={record?.id ?? 'baru'}
          open
          record={record}
          years={years}
          jenisOptions={jenisOptions}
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
          onHistory={record ? () => setParam('riwayat', `pengembangan_dtpr:${record.id}`) : undefined}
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
