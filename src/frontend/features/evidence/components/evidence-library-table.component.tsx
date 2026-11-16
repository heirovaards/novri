'use client';

import { useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { FileText, Image as ImageIcon, Library, Upload } from 'lucide-react';
import { toast } from 'sonner';
import { uploadLimits } from '@shared/constants/upload-limits';
import type { EvidenceFileRow } from '@backend/features/evidence/queries/list-evidence-files.query';
import { deleteUnlinkedFileAction } from '@backend/features/evidence/actions/delete-unlinked-file.action';
import { formatFileSize } from '@shared/format/format-file-size';
import { formatDateId } from '@shared/format/format-date-id';
import { Button } from '../../../shared/components/ui/button';
import { Badge } from '../../../shared/components/ui/badge';
import { Switch } from '../../../shared/components/ui/switch';
import { DataTable } from '../../../shared/components/data/data-table.component';
import type { DataTableColumn } from '../../../shared/components/data/data-table.component';
import { FilterBar } from '../../../shared/components/data/filter-bar.component';
import { EmptyState } from '../../../shared/components/data/empty-state.component';
import { ConfirmDialog } from '../../../shared/components/overlay/confirm-dialog.component';
import { useFileUpload } from '../../../shared/hooks/use-file-upload';

const TYPE_LABELS: Record<string, string> = { 'application/pdf': 'PDF', 'image/jpeg': 'JPG', 'image/png': 'PNG' };

export function EvidenceLibraryTable({ rows }: { rows: EvidenceFileRow[] }) {
  const router = useRouter();
  const [search, setSearch] = useState('');
  const [unlinkedOnly, setUnlinkedOnly] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<EvidenceFileRow | null>(null);
  const uploadInputRef = useRef<HTMLInputElement>(null);
  const { upload, uploading, error: uploadError } = useFileUpload();

  const query = search.trim().toLowerCase();
  const filteredRows = rows.filter((row) => (unlinkedOnly ? row.linkCount === 0 : true)).filter((row) => (query ? row.name.toLowerCase().includes(query) : true));

  const columns: DataTableColumn<EvidenceFileRow>[] = [
    {
      key: 'name',
      header: 'Nama file',
      cell: (row) => (
        <span className="flex min-w-0 items-center gap-2">
          {row.mime === 'application/pdf' ? <FileText aria-hidden className="size-4 shrink-0" /> : <ImageIcon aria-hidden className="size-4 shrink-0" />}
          <a href={`/api/files/${row.id}`} target="_blank" rel="noreferrer" className="truncate underline underline-offset-2">
            {row.name}
          </a>
        </span>
      ),
    },
    { key: 'mime', header: 'Jenis', cell: (row) => TYPE_LABELS[row.mime] ?? row.mime },
    { key: 'size', header: 'Ukuran', cell: (row) => formatFileSize(row.size) },
    { key: 'uploadedByName', header: 'Diunggah oleh', cell: (row) => row.uploadedByName ?? '—' },
    { key: 'createdAt', header: 'Tanggal', cell: (row) => formatDateId(row.createdAt) },
    {
      key: 'linkCount',
      header: 'Tertaut',
      cell: (row) => (row.linkCount === 0 ? <Badge variant="destructive">Tidak tertaut</Badge> : <span>{row.linkCount} entri</span>),
    },
    {
      key: 'actions',
      header: '',
      cell: (row) =>
        row.canDelete ? (
          <Button variant="ghost" size="sm" aria-label={`Hapus ${row.name}`} onClick={() => setDeleteTarget(row)}>
            Hapus
          </Button>
        ) : null,
    },
  ];

  async function handleDelete() {
    if (!deleteTarget) return;
    const result = await deleteUnlinkedFileAction({ fileId: deleteTarget.id });
    if (result.ok) {
      toast.success('Berkas dihapus.');
      router.refresh();
    } else {
      toast.error(result.message);
    }
    setDeleteTarget(null);
  }

  async function handleUploadPicked(files: FileList | null) {
    if (!files || files.length === 0) return;
    let added = 0;
    for (const file of Array.from(files)) if (await upload(file)) added += 1;

    if (added > 0) {
      toast.success(added === 1 ? 'Berkas diunggah.' : `${added} berkas diunggah.`);
      router.refresh();
    }
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="flex justify-end">
        <Button onClick={() => uploadInputRef.current?.click()} disabled={uploading}>
          <Upload aria-hidden className="size-4" /> {uploading ? 'Mengunggah…' : 'Unggah Berkas'}
        </Button>
        <input
          ref={uploadInputRef}
          type="file"
          accept={uploadLimits.allowedExtensions.join(',')}
          multiple
          className="sr-only"
          aria-label="Unggah berkas bukti"
          onChange={(event) => {
            void handleUploadPicked(event.target.files);
            event.target.value = '';
          }}
        />
      </div>
      {uploadError ? <p className="text-danger text-sm">{uploadError}</p> : null}

      <FilterBar
        search={search}
        onSearchChange={setSearch}
        hasActiveFilters={search.length > 0 || unlinkedOnly}
        onReset={() => {
          setSearch('');
          setUnlinkedOnly(false);
        }}
      >
        <label className="flex items-center gap-2 text-sm">
          <Switch checked={unlinkedOnly} onCheckedChange={setUnlinkedOnly} /> Tidak tertaut
        </label>
      </FilterBar>

      {filteredRows.length === 0 ? (
        <EmptyState icon={Library} message="Belum ada berkas bukti." />
      ) : (
        <DataTable columns={columns} rows={filteredRows} total={filteredRows.length} page={1} pageSize={25} onPageChange={() => {}} onPageSizeChange={() => {}} />
      )}

      {deleteTarget ? (
        <ConfirmDialog
          open
          onOpenChange={(open) => !open && setDeleteTarget(null)}
          title="Hapus berkas ini?"
          description={`"${deleteTarget.name}" akan dihapus permanen. Tindakan ini tidak dapat dibatalkan.`}
          confirmLabel="Hapus"
          destructive
          onConfirm={handleDelete}
        />
      ) : null}
    </div>
  );
}
