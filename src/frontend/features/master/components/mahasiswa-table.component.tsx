'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Plus, Upload, Users } from 'lucide-react';
import { toast } from 'sonner';
import type { MahasiswaRow } from '@backend/features/master/queries/list-mahasiswa.query';
import type { MahasiswaDetail } from '@backend/features/master/queries/get-mahasiswa.query';
import type { AcademicYearOption } from '@backend/features/period/queries/list-academic-years.query';
import { archiveMasterRecordAction } from '@backend/features/master/actions/archive-master-record.action';
import { jalurLabels } from '@shared/constants/jalur-labels';
import { mahasiswaStatusLabels } from '@shared/constants/mahasiswa-status-labels';
import { Button } from '../../../shared/components/ui/button';
import { Switch } from '../../../shared/components/ui/switch';
import { DataTable } from '../../../shared/components/data/data-table.component';
import type { DataTableColumn } from '../../../shared/components/data/data-table.component';
import { EntitySheet } from '../../../shared/components/overlay/entity-sheet.component';
import { StatusBadge } from '../../../shared/components/lkps/status-badge.component';
import { ConfirmDialog } from '../../../shared/components/overlay/confirm-dialog.component';
import { FilterBar } from '../../../shared/components/data/filter-bar.component';
import { EmptyState } from '../../../shared/components/data/empty-state.component';
import { MahasiswaForm } from './mahasiswa-form.component';
import { ImportWizardDialog } from '../../import/components/import-wizard-dialog.component';

const COLUMNS: DataTableColumn<MahasiswaRow>[] = [
  { key: 'nim', header: 'NIM', cell: (row) => row.nim },
  { key: 'nama', header: 'Nama', cell: (row) => row.nama },
  { key: 'angkatan', header: 'Angkatan', cell: (row) => row.angkatanLabel },
  { key: 'jalur', header: 'Jalur', cell: (row) => jalurLabels[row.jalur] },
  { key: 'status', header: 'Status Mahasiswa', cell: (row) => mahasiswaStatusLabels[row.status] },
  { key: 'active', header: 'Status', cell: (row) => <StatusBadge status={row.active ? 'active' : 'inactive'} /> },
];

export function MahasiswaTable({
  rows,
  detailsById,
  academicYears,
}: {
  rows: MahasiswaRow[];
  detailsById: Record<string, MahasiswaDetail>;
  academicYears: AcademicYearOption[];
}) {
  const router = useRouter();
  const [sheetRecord, setSheetRecord] = useState<MahasiswaDetail | 'new' | null>(null);
  const [archiveTarget, setArchiveTarget] = useState<MahasiswaDetail | null>(null);
  const [search, setSearch] = useState('');
  const [showArchived, setShowArchived] = useState(false);
  const [importOpen, setImportOpen] = useState(false);

  const query = search.trim().toLowerCase();
  const visibleRows = rows.filter((row) => showArchived || row.active);
  const filteredRows = query ? visibleRows.filter((row) => row.nama.toLowerCase().includes(query) || row.nim.toLowerCase().includes(query)) : visibleRows;

  function openRow(row: MahasiswaRow) {
    const detail = detailsById[row.id];
    if (detail) setSheetRecord(detail);
  }

  async function handleArchiveToggle() {
    if (!archiveTarget) return;
    const result = await archiveMasterRecordAction({ master: 'mahasiswa', id: archiveTarget.id, archived: archiveTarget.active });
    if (result.ok) {
      toast.success(archiveTarget.active ? 'Mahasiswa diarsipkan.' : 'Mahasiswa dipulihkan.');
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
      <ImportWizardDialog entity="mahasiswa" open={importOpen} onOpenChange={setImportOpen} onCommitted={() => router.refresh()} />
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
        <EmptyState icon={Users} message="Tidak ada Mahasiswa yang cocok." />
      ) : (
        <DataTable columns={COLUMNS} rows={filteredRows} total={filteredRows.length} page={1} pageSize={25} onPageChange={() => {}} onPageSizeChange={() => {}} onRowClick={openRow} />
      )}
      <EntitySheet open={sheetRecord !== null} onOpenChange={(open) => !open && setSheetRecord(null)} title={sheetRecord === 'new' ? 'Tambah Mahasiswa' : 'Ubah Mahasiswa'}>
        {sheetRecord ? (
          <MahasiswaForm
            record={sheetRecord === 'new' ? null : sheetRecord}
            academicYears={academicYears}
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
          title={archiveTarget.active ? 'Arsipkan Mahasiswa?' : 'Pulihkan Mahasiswa?'}
          description={archiveTarget.active ? `"${archiveTarget.nama}" tidak akan tersedia pada pemilihan baru.` : `"${archiveTarget.nama}" akan tersedia kembali pada pemilihan baru.`}
          confirmLabel={archiveTarget.active ? 'Arsipkan' : 'Pulihkan'}
          destructive={archiveTarget.active}
          onConfirm={handleArchiveToggle}
        />
      ) : null}
    </div>
  );
}
