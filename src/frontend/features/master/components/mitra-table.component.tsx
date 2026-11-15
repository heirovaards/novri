'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Plus, Handshake } from 'lucide-react';
import { toast } from 'sonner';
import type { MitraRow } from '@backend/features/master/queries/list-mitra.query';
import type { MitraDetail } from '@backend/features/master/queries/get-mitra.query';
import type { RefOptionPickerItem } from '@backend/features/master/queries/list-ref-options-for-form.query';
import { archiveMasterRecordAction } from '@backend/features/master/actions/archive-master-record.action';
import { Button } from '../../../shared/components/ui/button';
import { Switch } from '../../../shared/components/ui/switch';
import { DataTable } from '../../../shared/components/data/data-table.component';
import type { DataTableColumn } from '../../../shared/components/data/data-table.component';
import { EntitySheet } from '../../../shared/components/overlay/entity-sheet.component';
import { StatusBadge } from '../../../shared/components/lkps/status-badge.component';
import { ConfirmDialog } from '../../../shared/components/overlay/confirm-dialog.component';
import { FilterBar } from '../../../shared/components/data/filter-bar.component';
import { EmptyState } from '../../../shared/components/data/empty-state.component';
import { MitraForm } from './mitra-form.component';

const COLUMNS: DataTableColumn<MitraRow>[] = [
  { key: 'nama', header: 'Nama', cell: (row) => row.nama },
  { key: 'jenis', header: 'Jenis', cell: (row) => row.jenisLabel ?? '—' },
  { key: 'negara', header: 'Negara', cell: (row) => row.negara ?? '—' },
  { key: 'status', header: 'Status', cell: (row) => <StatusBadge status={row.active ? 'active' : 'inactive'} /> },
];

export function MitraTable({ rows, detailsById, jenisOptions }: { rows: MitraRow[]; detailsById: Record<string, MitraDetail>; jenisOptions: RefOptionPickerItem[] }) {
  const router = useRouter();
  const [sheetRecord, setSheetRecord] = useState<MitraDetail | 'new' | null>(null);
  const [archiveTarget, setArchiveTarget] = useState<MitraDetail | null>(null);
  const [search, setSearch] = useState('');
  const [showArchived, setShowArchived] = useState(false);

  const query = search.trim().toLowerCase();
  const visibleRows = rows.filter((row) => showArchived || row.active);
  const filteredRows = query ? visibleRows.filter((row) => row.nama.toLowerCase().includes(query)) : visibleRows;

  function openRow(row: MitraRow) {
    const detail = detailsById[row.id];
    if (detail) setSheetRecord(detail);
  }

  async function handleArchiveToggle() {
    if (!archiveTarget) return;
    const result = await archiveMasterRecordAction({ master: 'mitra', id: archiveTarget.id, archived: archiveTarget.active });
    if (result.ok) {
      toast.success(archiveTarget.active ? 'Mitra diarsipkan.' : 'Mitra dipulihkan.');
      setSheetRecord(null);
      router.refresh();
    } else {
      toast.error(result.message);
    }
    setArchiveTarget(null);
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="flex justify-end">
        <Button onClick={() => setSheetRecord('new')}>
          <Plus className="size-4" /> Tambah
        </Button>
      </div>
      <FilterBar
        search={search}
        onSearchChange={setSearch}
        hasActiveFilters={search.length > 0 || showArchived}
        onReset={() => {
          setSearch('');
          setShowArchived(false);
        }}
      >
        <label className="flex items-center gap-2 text-sm">
          <Switch checked={showArchived} onCheckedChange={setShowArchived} /> Tampilkan arsip
        </label>
      </FilterBar>
      {filteredRows.length === 0 ? (
        <EmptyState icon={Handshake} message="Tidak ada Mitra yang cocok." />
      ) : (
        <DataTable columns={COLUMNS} rows={filteredRows} total={filteredRows.length} page={1} pageSize={25} onPageChange={() => {}} onPageSizeChange={() => {}} onRowClick={openRow} />
      )}
      <EntitySheet open={sheetRecord !== null} onOpenChange={(open) => !open && setSheetRecord(null)} title={sheetRecord === 'new' ? 'Tambah Mitra' : 'Ubah Mitra'}>
        {sheetRecord ? (
          <MitraForm
            record={sheetRecord === 'new' ? null : sheetRecord}
            jenisOptions={jenisOptions}
            onDone={() => {
              setSheetRecord(null);
              router.refresh();
            }}
            onArchiveToggle={sheetRecord !== 'new' ? () => setArchiveTarget(sheetRecord) : undefined}
          />
        ) : null}
      </EntitySheet>
      {archiveTarget ? (
        <ConfirmDialog
          open
          onOpenChange={(open) => !open && setArchiveTarget(null)}
          title={archiveTarget.active ? 'Arsipkan Mitra?' : 'Pulihkan Mitra?'}
          description={archiveTarget.active ? `"${archiveTarget.nama}" tidak akan tersedia pada pemilihan baru.` : `"${archiveTarget.nama}" akan tersedia kembali pada pemilihan baru.`}
          confirmLabel={archiveTarget.active ? 'Arsipkan' : 'Pulihkan'}
          destructive={archiveTarget.active}
          onConfirm={handleArchiveToggle}
        />
      ) : null}
    </div>
  );
}
