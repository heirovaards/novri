'use client';

import { useEffect, useRef, useState } from 'react';
import { ChevronsUpDown, X } from 'lucide-react';
import { Popover, PopoverContent, PopoverTrigger } from '../ui/popover';
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from '../ui/command';
import { Button } from '../ui/button';
import { Badge } from '../ui/badge';

export type PersonOption = { id: string; name: string; code: string };

export function PersonPicker({
  multiple = false,
  value,
  onChange,
  onSearch,
  placeholder = 'Cari nama atau kode…',
  disabled,
}: {
  multiple?: boolean;
  value: PersonOption[];
  onChange: (value: PersonOption[]) => void;
  onSearch: (query: string) => Promise<PersonOption[]>;
  placeholder?: string;
  disabled?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState('');
  const [results, setResults] = useState<PersonOption[]>([]);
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

  function selectOption(option: PersonOption) {
    if (multiple) {
      if (!value.some((item) => item.id === option.id)) onChange([...value, option]);
      setSearch('');
    } else {
      onChange([option]);
      setOpen(false);
    }
  }

  function removeOption(id: string) {
    onChange(value.filter((item) => item.id !== id));
  }

  const selectedIds = new Set(value.map((item) => item.id));

  return (
    <div className="flex flex-col gap-2">
      {multiple && value.length > 0 ? (
        <div className="flex flex-wrap gap-1.5">
          {value.map((option) => (
            <Badge key={option.id} variant="secondary" className="gap-1 pr-1">
              {option.name}
              <button type="button" onClick={() => removeOption(option.id)} aria-label={`Hapus ${option.name}`} className="rounded-full p-0.5 hover:bg-muted">
                <X className="size-3" />
              </button>
            </Badge>
          ))}
        </div>
      ) : null}
      {!multiple && value[0] ? (
        <div className="flex items-center justify-between rounded-md border border-input px-3 py-2 text-sm">
          <span>
            {value[0].name} <span className="text-muted-foreground">· {value[0].code}</span>
          </span>
          <button type="button" onClick={() => removeOption(value[0]!.id)} aria-label={`Hapus ${value[0].name}`} className="rounded-full p-0.5 hover:bg-muted">
            <X className="size-3.5" />
          </button>
        </div>
      ) : (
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
                  {results
                    .filter((option) => !selectedIds.has(option.id))
                    .map((option) => (
                      <CommandItem key={option.id} value={option.id} onSelect={() => selectOption(option)}>
                        <div className="flex flex-col">
                          <span>{option.name}</span>
                          <span className="text-xs text-muted-foreground">{option.code}</span>
                        </div>
                      </CommandItem>
                    ))}
                </CommandGroup>
              </CommandList>
            </Command>
          </PopoverContent>
        </Popover>
      )}
    </div>
  );
}
