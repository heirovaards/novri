'use client';

import { useEffect, useRef, useState } from 'react';
import { ChevronsUpDown, X } from 'lucide-react';
import { Popover, PopoverContent, PopoverTrigger } from '../ui/popover';
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from '../ui/command';
import { Button } from '../ui/button';

export type PickerOption = { id: string; label: string };

export function OptionPicker({
  value,
  onChange,
  onSearch,
  placeholder = 'Cari…',
  footerAction,
  disabled,
}: {
  value: PickerOption | null;
  onChange: (value: PickerOption | null) => void;
  onSearch: (query: string) => Promise<PickerOption[]>;
  placeholder?: string;
  footerAction?: { label: string; onAction: () => void };
  disabled?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState('');
  const [results, setResults] = useState<PickerOption[]>([]);
  const [loading, setLoading] = useState(false);
  const requestId = useRef(0);

  useEffect(() => {
    if (!open) return;
    const id = ++requestId.current;
    const handle = setTimeout(async () => {
      const found = await onSearch(search);
      if (requestId.current === id) {
        setResults(found);
        setLoading(false);
      }
    }, 300);
    return () => clearTimeout(handle);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [search, open]);

  function handleOpenChange(next: boolean) {
    setOpen(next);
    if (next) setLoading(true);
  }

  function handleSearchChange(next: string) {
    setSearch(next);
    setLoading(true);
  }

  if (value) {
    return (
      <div className="flex items-center justify-between rounded-md border border-input px-3 py-2 text-sm">
        <span>{value.label}</span>
        <button type="button" onClick={() => onChange(null)} aria-label={`Hapus ${value.label}`} className="rounded-full p-0.5 hover:bg-muted" disabled={disabled}>
          <X className="size-3.5" />
        </button>
      </div>
    );
  }

  return (
    <Popover open={open} onOpenChange={handleOpenChange}>
      <PopoverTrigger asChild>
        <Button type="button" variant="outline" disabled={disabled} className="w-full justify-between font-normal text-muted-foreground">
          {placeholder}
          <ChevronsUpDown className="size-4 opacity-50" />
        </Button>
      </PopoverTrigger>
      <PopoverContent className="w-[320px] p-0" align="start">
        <Command shouldFilter={false}>
          <CommandInput value={search} onValueChange={handleSearchChange} placeholder={placeholder} />
          <CommandList>
            {loading ? <div className="py-6 text-center text-sm text-muted-foreground">Mencari…</div> : null}
            {!loading && results.length === 0 ? <CommandEmpty>Tidak ditemukan.</CommandEmpty> : null}
            <CommandGroup>
              {results.map((option) => (
                <CommandItem
                  key={option.id}
                  value={option.id}
                  onSelect={() => {
                    onChange(option);
                    setOpen(false);
                  }}
                >
                  {option.label}
                </CommandItem>
              ))}
            </CommandGroup>
          </CommandList>
          {footerAction ? (
            <div className="border-t border-border p-1">
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className="w-full justify-start"
                onClick={() => {
                  setOpen(false);
                  footerAction.onAction();
                }}
              >
                {footerAction.label}
              </Button>
            </div>
          ) : null}
        </Command>
      </PopoverContent>
    </Popover>
  );
}
