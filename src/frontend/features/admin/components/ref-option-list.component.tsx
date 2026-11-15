'use client';

import { ChevronDown, ChevronUp, Pencil } from 'lucide-react';
import { toast } from 'sonner';
import type { RefOptionRow } from '@backend/features/admin/queries/list-ref-options.query';
import { setRefOptionActiveAction } from '@backend/features/admin/actions/set-ref-option-active.action';
import { Switch } from '../../../shared/components/ui/switch';
import { Button } from '../../../shared/components/ui/button';
import { EmptyState } from '../../../shared/components/data/empty-state.component';

export function RefOptionList({
  options,
  onReorder,
  onEdit,
  onToggled,
}: {
  options: RefOptionRow[];
  onReorder: (orderedIds: string[]) => void;
  onEdit: (option: RefOptionRow) => void;
  onToggled: () => void;
}) {
  async function handleToggle(option: RefOptionRow, active: boolean) {
    const result = await setRefOptionActiveAction({ id: option.id, active });
    if (result.ok) {
      toast.success(active ? 'Opsi diaktifkan.' : 'Opsi dinonaktifkan.');
      onToggled();
    } else {
      toast.error(result.message);
    }
  }

  function move(index: number, direction: -1 | 1) {
    const target = index + direction;
    if (target < 0 || target >= options.length) return;
    const next = [...options];
    [next[index], next[target]] = [next[target]!, next[index]!];
    onReorder(next.map((option) => option.id));
  }

  if (options.length === 0) {
    return <EmptyState icon={Pencil} message="Belum ada opsi untuk jenis ini." />;
  }

  return (
    <div className="flex flex-col divide-y divide-border rounded-md border border-border">
      {options.map((option, index) => (
        <div key={option.id} className="flex items-center gap-3 px-4 py-2.5">
          <div className="flex flex-col">
            <button
              type="button"
              aria-label="Naikkan urutan"
              disabled={index === 0}
              onClick={() => move(index, -1)}
              className="text-muted-foreground disabled:opacity-30"
            >
              <ChevronUp className="size-3.5" />
            </button>
            <button
              type="button"
              aria-label="Turunkan urutan"
              disabled={index === options.length - 1}
              onClick={() => move(index, 1)}
              className="text-muted-foreground disabled:opacity-30"
            >
              <ChevronDown className="size-3.5" />
            </button>
          </div>
          <span className="flex-1 text-sm">{option.label}</span>
          <Switch checked={option.active} onCheckedChange={(checked) => handleToggle(option, checked)} aria-label={`Aktif: ${option.label}`} />
          <Button type="button" variant="ghost" size="sm" onClick={() => onEdit(option)} aria-label={`Ubah ${option.label}`}>
            Ubah
          </Button>
        </div>
      ))}
    </div>
  );
}
