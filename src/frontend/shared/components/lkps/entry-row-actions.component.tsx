'use client';

import { MoreHorizontal, Pencil, History, Trash2 } from 'lucide-react';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '../ui/dropdown-menu';
import { Button } from '../ui/button';

/**
 * One "⋯" menu rather than inline buttons plus a touch fallback: the menu is the only form that
 * is equally reachable by pointer, touch and keyboard, and it gives each row a single accessible
 * name instead of three identical "Ubah" buttons repeated down the table. The trigger dims until
 * the row is hovered or holds focus, which needs `group` on the row.
 */
export function EntryRowActions({
  rowLabel,
  onEdit,
  onHistory,
  onDelete,
}: {
  /** Names the row in the trigger's accessible name, e.g. the entry summary. */
  rowLabel: string;
  onEdit?: () => void;
  onHistory?: () => void;
  onDelete?: () => void;
}) {
  if (!onEdit && !onHistory && !onDelete) return null;

  return (
    // The row itself opens the sheet; the menu must not trigger that as well.
    <div onClick={(event) => event.stopPropagation()} className="flex justify-end">
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button
            variant="ghost"
            size="icon-sm"
            aria-label={`Tindakan untuk ${rowLabel}`}
            className="opacity-60 transition-opacity group-hover:opacity-100 group-focus-within:opacity-100 focus-visible:opacity-100"
          >
            <MoreHorizontal aria-hidden />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          {onEdit ? (
            <DropdownMenuItem onSelect={onEdit}>
              <Pencil aria-hidden /> Ubah
            </DropdownMenuItem>
          ) : null}
          {onHistory ? (
            <DropdownMenuItem onSelect={onHistory}>
              <History aria-hidden /> Riwayat
            </DropdownMenuItem>
          ) : null}
          {onDelete ? (
            <DropdownMenuItem variant="destructive" onSelect={onDelete}>
              <Trash2 aria-hidden /> Hapus
            </DropdownMenuItem>
          ) : null}
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  );
}
