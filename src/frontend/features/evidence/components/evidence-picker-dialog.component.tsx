'use client';

import { useEffect, useRef, useState } from 'react';
import { FileText, Image as ImageIcon } from 'lucide-react';
import type { FileRef } from '@shared/types/file-ref.type';
import { formatFileSize } from '@shared/format/format-file-size';
import { searchEvidenceOptionsQuery } from '@backend/features/evidence/queries/search-evidence-options.query';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '../../../shared/components/ui/dialog';
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from '../../../shared/components/ui/command';

export function EvidencePickerDialog({ open, onOpenChange, onSelect }: { open: boolean; onOpenChange: (open: boolean) => void; onSelect: (file: FileRef) => void }) {
  const [search, setSearch] = useState('');
  const [results, setResults] = useState<FileRef[]>([]);
  const [loading, setLoading] = useState(false);
  const requestId = useRef(0);

  useEffect(() => {
    if (!open) return;
    const id = ++requestId.current;
    const handle = setTimeout(async () => {
      setLoading(true);
      const found = await searchEvidenceOptionsQuery(search);
      if (requestId.current === id) {
        setResults(found);
        setLoading(false);
      }
    }, 300);
    return () => clearTimeout(handle);
  }, [search, open]);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-[560px]">
        <DialogHeader>
          <DialogTitle>Pilih dari pustaka bukti</DialogTitle>
          <DialogDescription>Tautkan berkas yang sudah pernah diunggah.</DialogDescription>
        </DialogHeader>

        <Command shouldFilter={false}>
          <CommandInput placeholder="Cari nama berkas…" value={search} onValueChange={setSearch} />
          <CommandList>
            {loading ? <CommandEmpty>Memuat…</CommandEmpty> : <CommandEmpty>Tidak ada berkas yang cocok.</CommandEmpty>}
            <CommandGroup>
              {results.map((file) => (
                <CommandItem key={file.id} value={file.id} onSelect={() => onSelect(file)}>
                  {file.mime === 'application/pdf' ? <FileText aria-hidden className="size-4" /> : <ImageIcon aria-hidden className="size-4" />}
                  <span className="min-w-0 flex-1 truncate">{file.name}</span>
                  <span className="text-muted-foreground text-xs">{formatFileSize(file.size)}</span>
                </CommandItem>
              ))}
            </CommandGroup>
          </CommandList>
        </Command>
      </DialogContent>
    </Dialog>
  );
}
