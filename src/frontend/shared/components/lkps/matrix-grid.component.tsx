'use client';

import { useRef, useState } from 'react';
import { toast } from 'sonner';
import { Checkbox } from '../ui/checkbox';
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '../ui/tooltip';

export type MatrixGridRow = {
  id: string;
  label: string;
  /** A row the caller may not edit — rendered disabled with a tooltip (DESIGN §6.1). */
  disabled?: boolean;
  disabledReason?: string;
};

export type MatrixGridColumn = { id: string; label: string };

export type MatrixGridProps = {
  rowHeader: string;
  rows: MatrixGridRow[];
  columns: MatrixGridColumn[];
  isChecked: (rowId: string, columnId: string) => boolean;
  /** Toggles one cell; resolves `false` (or throws/rejects) to roll the optimistic change back. */
  onToggle: (rowId: string, columnId: string, next: boolean) => Promise<boolean>;
  cellLabel: (row: MatrixGridRow, column: MatrixGridColumn) => string;
  /** The period is locked, or the caller has no write capability at all: every cell is inert. */
  readOnly?: boolean;
};

const defaultDisabledReason = 'Hanya pengampu mata kuliah ini yang dapat mengubah.';

function cellKey(rowId: string, columnId: string): string {
  return `${rowId}::${columnId}`;
}

/**
 * DESIGN §6.1/§7.4 point 8 and §7.7: the one checkbox-matrix editor behind 2.B.1 and 2.B.2.
 * Every cell toggle is optimistic — the checkbox flips immediately, `onToggle` runs in the
 * background, and a failure flips it back with a toast rather than leaving the grid out of sync
 * with the server it never actually wrote to.
 */
export function MatrixGrid({ rowHeader, rows, columns, isChecked, onToggle, cellLabel, readOnly = false }: MatrixGridProps) {
  const [overrides, setOverrides] = useState<Record<string, boolean>>({});
  const [pendingKeys, setPendingKeys] = useState<Record<string, boolean>>({});
  const cellRefs = useRef<Map<string, HTMLButtonElement>>(new Map());

  function checkedFor(rowId: string, columnId: string): boolean {
    const key = cellKey(rowId, columnId);
    return key in overrides ? overrides[key]! : isChecked(rowId, columnId);
  }

  async function handleToggle(row: MatrixGridRow, column: MatrixGridColumn): Promise<void> {
    const key = cellKey(row.id, column.id);
    const next = !checkedFor(row.id, column.id);

    setOverrides((current) => ({ ...current, [key]: next }));
    setPendingKeys((current) => ({ ...current, [key]: true }));

    let ok = false;
    try {
      ok = await onToggle(row.id, column.id, next);
    } catch {
      ok = false;
    }

    setPendingKeys((current) => {
      const rest = { ...current };
      delete rest[key];
      return rest;
    });

    if (!ok) {
      setOverrides((current) => ({ ...current, [key]: !next }));
      toast.error('Perubahan gagal disimpan. Coba lagi.');
    }
  }

  function moveFocus(rowIndex: number, columnIndex: number, deltaRow: number, deltaColumn: number): void {
    const targetRow = rows[rowIndex + deltaRow];
    const targetColumn = columns[columnIndex + deltaColumn];
    if (!targetRow || !targetColumn) return;
    cellRefs.current.get(cellKey(targetRow.id, targetColumn.id))?.focus();
  }

  return (
    <TooltipProvider>
      <div className="overflow-x-auto rounded-md border border-border">
        <table className="w-full border-collapse text-sm">
          <thead>
            <tr>
              <th scope="col" className="sticky left-0 z-10 min-w-40 border-b border-border bg-muted px-3 py-2 text-left text-xs font-semibold">
                {rowHeader}
              </th>
              {columns.map((column) => (
                <th key={column.id} scope="col" className="w-10 min-w-10 border-b border-border bg-muted px-2 py-2 text-center text-xs font-semibold">
                  {column.label}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((row, rowIndex) => (
              <tr key={row.id}>
                <th scope="row" className="sticky left-0 z-10 border-b border-border bg-background px-3 py-2 text-left text-sm font-normal">
                  {row.label}
                </th>
                {columns.map((column, columnIndex) => {
                  const key = cellKey(row.id, column.id);
                  const disabled = readOnly || Boolean(row.disabled);
                  const checkbox = (
                    <Checkbox
                      ref={(element: HTMLButtonElement | null) => {
                        if (element) cellRefs.current.set(key, element);
                        else cellRefs.current.delete(key);
                      }}
                      checked={checkedFor(row.id, column.id)}
                      disabled={disabled}
                      aria-label={cellLabel(row, column)}
                      data-pending={pendingKeys[key] ? 'true' : undefined}
                      onCheckedChange={() => handleToggle(row, column)}
                      onKeyDown={(event) => {
                        if (event.key === 'ArrowRight') {
                          event.preventDefault();
                          moveFocus(rowIndex, columnIndex, 0, 1);
                        } else if (event.key === 'ArrowLeft') {
                          event.preventDefault();
                          moveFocus(rowIndex, columnIndex, 0, -1);
                        } else if (event.key === 'ArrowDown') {
                          event.preventDefault();
                          moveFocus(rowIndex, columnIndex, 1, 0);
                        } else if (event.key === 'ArrowUp') {
                          event.preventDefault();
                          moveFocus(rowIndex, columnIndex, -1, 0);
                        }
                      }}
                    />
                  );

                  return (
                    <td key={column.id} className="border-b border-border p-0 text-center">
                      <div className="flex size-10 items-center justify-center">
                        {row.disabled && !readOnly ? (
                          <Tooltip>
                            {/* The trigger wraps a plain span, not the checkbox itself — Radix's `asChild` merge would
                                otherwise overwrite the checkbox's own `data-state` (checked/unchecked) with the
                                tooltip's (open/closed). */}
                            <TooltipTrigger asChild>
                              <span className="inline-flex" tabIndex={-1}>
                                {checkbox}
                              </span>
                            </TooltipTrigger>
                            <TooltipContent>{row.disabledReason ?? defaultDisabledReason}</TooltipContent>
                          </Tooltip>
                        ) : (
                          checkbox
                        )}
                      </div>
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </TooltipProvider>
  );
}
