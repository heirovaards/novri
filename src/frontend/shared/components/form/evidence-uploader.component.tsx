'use client';

import { useId, useRef, useState } from 'react';
import { FileText, Image as ImageIcon, Library, Upload, X } from 'lucide-react';
import type { FileRef } from '@shared/types/file-ref.type';
import { uploadLimits } from '@shared/constants/upload-limits';
import { formatFileSize } from '@shared/format/format-file-size';
import { cn } from 'cn';
import { Button } from '../ui/button';
import { Progress } from '../ui/progress';
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '../ui/tooltip';
import { useFileUpload } from '../../hooks/use-file-upload';
import { EvidencePickerDialog } from '../../../features/evidence/components/evidence-picker-dialog.component';

const ACCEPT = uploadLimits.allowedExtensions.join(',');

export function EvidenceUploader({
  value,
  onChange,
  required = false,
  label = 'Link Bukti',
  readOnly = false,
  invalid = false,
}: {
  value: FileRef[];
  onChange: (files: FileRef[]) => void;
  required?: boolean;
  label?: string;
  readOnly?: boolean;
  /** The entry was submitted without a required file; DESIGN §6.2 turns the box danger. */
  invalid?: boolean;
}) {
  const inputId = useId();
  const inputRef = useRef<HTMLInputElement>(null);
  const [dragging, setDragging] = useState(false);
  const [pickerOpen, setPickerOpen] = useState(false);
  const { upload, uploading, progress, error, clearError } = useFileUpload();

  const hint = required ? `Unggah PDF/JPG/PNG, maks. ${uploadLimits.maxSizeMb} MB` : 'Lampiran internal (opsional, tidak ikut diekspor)';

  async function addFiles(files: FileList | File[]) {
    clearError();
    const added: FileRef[] = [];
    for (const file of Array.from(files)) {
      const result = await upload(file);
      if (result) added.push({ id: result.id, name: result.name, size: result.size, mime: result.mime });
    }
    if (added.length === 0) return;

    const merged = [...value];
    for (const file of added) if (!merged.some((existing) => existing.id === file.id)) merged.push(file);
    onChange(merged);
  }

  function removeFile(fileId: string) {
    onChange(value.filter((file) => file.id !== fileId));
  }

  function handleDrop(event: React.DragEvent) {
    event.preventDefault();
    setDragging(false);
    if (readOnly || event.dataTransfer.files.length === 0) return;
    void addFiles(event.dataTransfer.files);
  }

  return (
    <div className="space-y-2">
      <span className="text-sm font-medium">
        {label}
        {required ? <span className="text-danger"> *</span> : null}
      </span>

      {value.length > 0 ? (
        <ul className="divide-border divide-y rounded-md border">
          {value.map((file) => (
            <li key={file.id} className="flex items-center gap-3 px-3 py-2">
              {file.mime === 'application/pdf' ? <FileText aria-hidden className="size-4 shrink-0" /> : <ImageIcon aria-hidden className="size-4 shrink-0" />}
              <a href={`/api/files/${file.id}`} target="_blank" rel="noreferrer" className="min-w-0 flex-1 truncate text-sm underline underline-offset-2">
                {file.name}
              </a>
              <span className="text-muted-foreground shrink-0 text-xs">{formatFileSize(file.size)}</span>
              {readOnly ? null : (
                <TooltipProvider>
                  <Tooltip>
                    <TooltipTrigger asChild>
                      <Button type="button" variant="ghost" size="icon" aria-label={`Hapus ${file.name}`} onClick={() => removeFile(file.id)}>
                        <X aria-hidden className="size-4" />
                      </Button>
                    </TooltipTrigger>
                    <TooltipContent>{`Hapus ${file.name}`}</TooltipContent>
                  </Tooltip>
                </TooltipProvider>
              )}
            </li>
          ))}
        </ul>
      ) : null}

      {readOnly ? null : (
        <div
          onDragOver={(event) => {
            event.preventDefault();
            setDragging(true);
          }}
          onDragLeave={() => setDragging(false)}
          onDrop={handleDrop}
          className={cn('rounded-md border border-dashed p-4 text-center', dragging && 'border-primary bg-muted', (invalid || error) && 'border-danger')}
        >
          {uploading ? (
            <div className="space-y-2" aria-live="polite">
              <p className="text-muted-foreground text-sm">Mengunggah…</p>
              <Progress value={progress} />
            </div>
          ) : (
            <div className="space-y-2">
              <Upload aria-hidden className="text-muted-foreground mx-auto size-5" />
              <p className="text-muted-foreground text-sm">{hint}</p>
              <div className="flex flex-wrap justify-center gap-2">
                <Button type="button" variant="outline" size="sm" onClick={() => inputRef.current?.click()}>
                  {value.length > 0 ? 'Tambah file' : 'Pilih file'}
                </Button>
                <Button type="button" variant="ghost" size="sm" onClick={() => setPickerOpen(true)}>
                  <Library aria-hidden className="size-4" />
                  Pilih dari pustaka bukti
                </Button>
              </div>
            </div>
          )}

          <input
            ref={inputRef}
            id={inputId}
            type="file"
            accept={ACCEPT}
            multiple
            className="sr-only"
            aria-label={`${label}: pilih file`}
            onChange={(event) => {
              if (event.target.files) void addFiles(event.target.files);
              event.target.value = '';
            }}
          />
        </div>
      )}

      {error ? <p className="text-danger text-sm">{error}</p> : null}
      {invalid && !error ? <p className="text-danger text-sm">Link Bukti wajib diunggah sebelum diajukan.</p> : null}

      <EvidencePickerDialog
        open={pickerOpen}
        onOpenChange={setPickerOpen}
        onSelect={(file) => {
          setPickerOpen(false);
          if (!value.some((existing) => existing.id === file.id)) onChange([...value, file]);
        }}
      />
    </div>
  );
}
