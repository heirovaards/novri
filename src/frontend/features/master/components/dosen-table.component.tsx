'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Plus, Upload, UserSquare2 } from 'lucide-react';
import { toast } from 'sonner';
import type { DosenRow } from '@backend/features/master/queries/list-dosen.query';
import type { DosenDetail } from '@backend/features/master/queries/get-dosen.query';
import type { RefOptionPickerItem } from '@backend/features/master/queries/list-ref-options-for-form.query';
import type { ResolvedYear } from '@shared/types/period.type';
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
import { DosenForm } from './dosen-form.component';
import { ImportWizardDialog } from '../../import/components/import-wizard-dialog.component';

const COLUMNS: DataTableColumn<DosenRow>[] = [
  { key: 'nidn', header: 'NIDN', cell: (row) => row.nidn },
  { key: 'nama', header: 'Nama', cell: (row) => row.nama },
  { key: 'pendidikanTerakhir', header: 'Pendidikan Terakhir', cell: (row) => row.pendidikanTerakhir ?? '—' },
  { key: 'jabatanFungsional', header: 'Jabatan Fungsional', cell: (row) => row.jabatanFungsional ?? '—' },
  { key: 'status', header: 'Status', cell: (row) => <StatusBadge status={row.active ? 'active' : 'inactive'} /> },
];

export function DosenTable({
  rows,
  detailsById,
  years,
  jabatanStrukturalOptions,
}: {
  rows: DosenRow[];
  detailsById: Record<string, DosenDetail>;
  years: ResolvedYear[];
  jabatanStrukturalOptions: RefOptionPickerItem[];
}) {
  const router = useRouter();
  const [sheetRecord, setSheetRecord] = useState<DosenDetail | 'new' | null>(null);
  const [archiveTarget, setArchiveTarget] = useState<DosenDetail | null>(null);
  const [search, setSearch] = useState('');
  const [showArchived, setShowArchived] = useState(false);
  const [importOpen, setImportOpen] = useState(false);

  const query = search.trim().toLowerCase();
  const visibleRows = rows.filter((row) => showArchived || row.active);
  const filteredRows = query ? visibleRows.filter((row) => row.nama.toLowerCase().includes(query) || row.nidn.toLowerCase().includes(query)) : visibleRows;

  function openRow(row: DosenRow) {
    const detail = detailsById[row.id];
    if (detail) setSheetRecord(detail);
  }

  async function handleArchiveToggle() {
    if (!archiveTarget) return;
    const result = await archiveMasterRecordAction({ master: 'dosen', id: archiveTarget.id, archived: archiveTarget.active });
    if (result.ok) {
      toast.success(archiveTarget.active ? 'Dosen diarsipkan.' : 'Dosen dipulihkan.');
      setSheetRecord(null);
      router.refresh();
    } else {
      toast.error(result.message);
    }
    setArchiveTarget(null);
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="flex justify-end gap-2">
        <Button variant="outline" onClick={() => setImportOpen(true)}>
          <Upload className="size-4" /> Impor Excel
        </Button>
        <Button onClick={() => setSheetRecord('new')}>
          <Plus className="size-4" /> Tambah
        </Button>
      </div>
      <ImportWizardDialog entity="dosen" open={importOpen} onOpenChange={setImportOpen} onCommitted={() => router.refresh()} />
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
        <EmptyState icon={UserSquare2} message="Tidak ada Dosen yang cocok." />
      ) : (
        <DataTable columns={COLUMNS} rows={filteredRows} total={filteredRows.length} page={1} pageSize={25} onPageChange={() => {}} onPageSizeChange={() => {}} onRowClick={openRow} />
      )}
      <EntitySheet open={sheetRecord !== null} onOpenChange={(open) => !open && setSheetRecord(null)} title={sheetRecord === 'new' ? 'Tambah Dosen' : 'Ubah Dosen'}>
        {sheetRecord ? (
          <DosenForm
            record={sheetRecord === 'new' ? null : sheetRecord}
            years={years}
            jabatanStrukturalOptions={jabatanStrukturalOptions}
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
          title={archiveTarget.active ? 'Arsipkan Dosen?' : 'Pulihkan Dosen?'}
          description={archiveTarget.active ? `"${archiveTarget.nama}" tidak akan tersedia pada pemilihan baru.` : `"${archiveTarget.nama}" akan tersedia kembali pada pemilihan baru.`}
          confirmLabel={archiveTarget.active ? 'Arsipkan' : 'Pulihkan'}
          destructive={archiveTarget.active}
          onConfirm={handleArchiveToggle}
        />
      ) : null}
    </div>
  );
}
