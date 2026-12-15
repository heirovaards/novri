'use client';

import { useState } from 'react';
import { Download, Upload } from 'lucide-react';
import { toast } from 'sonner';
import type { ImportPreview } from '@shared/types/import-preview.type';
import type { TableImportCommitResult } from '@shared/types/table-import.type';
import { tableImportCatalog } from '@shared/constants/table-import-catalog';
import { commitTableImportAction } from '@backend/features/import/actions/commit-table-import.action';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '../../../shared/components/ui/dialog';
import { Button } from '../../../shared/components/ui/button';
import { Badge } from '../../../shared/components/ui/badge';
import { Checkbox } from '../../../shared/components/ui/checkbox';
import { Alert, AlertDescription } from '../../../shared/components/ui/alert';
import { ImportReviewTable } from './import-review-table.component';

/**
 * Generic 3-step wizard (Unggah -> Tinjau -> Selesai) for any key in `tableImportCatalog`,
 * including `dosen`/`mahasiswa` — the registry wraps their existing logic behind the same
 * `/api/import/tabel/${key}/*` routes, so this dialog never special-cases an entity.
 */
export function TableImportDialog({
  importKey,
  open,
  onOpenChange,
  onCommitted,
}: {
  importKey: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onCommitted: () => void;
}) {
  const catalogItem = tableImportCatalog.find((item) => item.key === importKey);
  const [step, setStep] = useState<'upload' | 'review' | 'done'>('upload');
  const [file, setFile] = useState<File | null>(null);
  const [isUploading, setIsUploading] = useState(false);
  const [preview, setPreview] = useState<ImportPreview | null>(null);
  const [updateExisting, setUpdateExisting] = useState(false);
  const [isCommitting, setIsCommitting] = useState(false);
  const [commitResult, setCommitResult] = useState<TableImportCommitResult | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  function reset() {
    setStep('upload');
    setFile(null);
    setPreview(null);
    setUpdateExisting(false);
    setCommitResult(null);
    setErrorMessage(null);
  }

  async function handleUpload() {
    if (!file) return;
    setIsUploading(true);
    setErrorMessage(null);
    try {
      const formData = new FormData();
      formData.set('file', file);
      const response = await fetch(`/api/import/tabel/${importKey}/preview`, { method: 'POST', body: formData });
      const body = await response.json();
      if (!response.ok) {
        setErrorMessage(body.message ?? 'Gagal membaca berkas.');
        return;
      }
      setPreview(body as ImportPreview);
      setStep('review');
    } catch {
      setErrorMessage('Gagal mengunggah berkas.');
    } finally {
      setIsUploading(false);
    }
  }

  async function handleCommit() {
    if (!preview) return;
    setIsCommitting(true);
    setErrorMessage(null);
    try {
      const result = await commitTableImportAction({ jobId: preview.jobId, updateExisting });
      if (!result.ok) {
        setErrorMessage(result.message);
        return;
      }
      setCommitResult(result.data);
      setStep('done');
      toast.success('Impor berhasil disimpan.');
      onCommitted();
    } finally {
      setIsCommitting(false);
    }
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!next) reset();
        onOpenChange(next);
      }}
    >
      <DialogContent className="sm:max-w-[720px]">
        <DialogHeader>
          <DialogTitle>Impor {catalogItem?.title ?? 'Tabel'} dari Excel</DialogTitle>
        </DialogHeader>

        {errorMessage ? (
          <Alert variant="danger">
            <AlertDescription>{errorMessage}</AlertDescription>
          </Alert>
        ) : null}

        {step === 'upload' ? (
          <div className="flex flex-col gap-4">
            <a href={`/api/import/tabel/${importKey}/template`} className="inline-flex items-center gap-1.5 text-sm text-primary underline-offset-4 hover:underline">
              <Download className="size-4" /> Unduh templat
            </a>
            <div className="flex flex-col items-center gap-3 rounded-md border border-dashed border-border p-8 text-center">
              <Upload aria-hidden className="size-8 text-muted-foreground" />
              <p className="text-sm text-muted-foreground">Unggah berkas .xlsx, maks. 2.000 baris.</p>
              <input type="file" accept=".xlsx" onChange={(event) => setFile(event.target.files?.[0] ?? null)} className="text-sm" />
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
                Batal
              </Button>
              <Button type="button" disabled={!file || isUploading} onClick={handleUpload}>
                {isUploading ? 'Memproses…' : 'Tinjau'}
              </Button>
            </DialogFooter>
          </div>
        ) : null}

        {step === 'review' && preview ? (
          <div className="flex flex-col gap-4">
            <div className="flex flex-wrap gap-2">
              <Badge variant="outline">Valid: {preview.validCount}</Badge>
              <Badge variant="destructive">Galat: {preview.errorCount}</Badge>
              <Badge variant="secondary">Duplikat: {preview.duplicateCount}</Badge>
            </div>
            <ImportReviewTable rows={preview.problemRows} />
            {catalogItem?.supportsUpdateExisting ? (
              <label className="flex items-center gap-2 text-sm">
                <Checkbox checked={updateExisting} onCheckedChange={(checked) => setUpdateExisting(checked === true)} />
                Perbarui data yang sudah ada
              </label>
            ) : null}
            {preview.problemRows.length > 0 ? (
              <a href={`/api/import/${preview.jobId}/error-report`} className="inline-flex items-center gap-1.5 text-sm text-primary underline-offset-4 hover:underline">
                <Download className="size-4" /> Unduh laporan galat
              </a>
            ) : null}
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setStep('upload')}>
                Kembali
              </Button>
              <Button
                type="button"
                disabled={isCommitting || (preview.validCount === 0 && (preview.duplicateCount === 0 || !updateExisting))}
                onClick={handleCommit}
              >
                {isCommitting ? 'Menyimpan…' : 'Impor'}
              </Button>
            </DialogFooter>
          </div>
        ) : null}

        {step === 'done' && commitResult ? (
          <div className="flex flex-col gap-4">
            <p className="text-sm">
              {commitResult.inserted} ditambahkan · {commitResult.updated} diperbarui · {commitResult.skipped} dilewati
            </p>
            <DialogFooter>
              <Button
                type="button"
                onClick={() => {
                  reset();
                  onOpenChange(false);
                }}
              >
                Selesai
              </Button>
            </DialogFooter>
          </div>
        ) : null}
      </DialogContent>
    </Dialog>
  );
}
