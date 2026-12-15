'use client';

import Link from 'next/link';
import { ListChecks, MoreHorizontal, Plus } from 'lucide-react';
import type { TableStatus } from '@shared/types/table-status.type';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '../ui/dropdown-menu';
import { Button } from '../ui/button';
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '../ui/tooltip';
import { TableImportButton } from '../../../features/import/components/table-import-button.component';
import { StatusBadge } from './status-badge.component';
import { workScreenAddButtonId } from '../../lib/work-screen-add-button-id';

/**
 * Takes the title and status as props rather than reading `lkpsTableRegistry`: the registry is
 * backend code built on Drizzle tables, so the screen resolves the definition and passes it down.
 * Every control is omitted when its callback is absent — DESIGN §10's "no permission for an
 * action: the control is not rendered".
 */
export function TableWorkHeader({
  tableCode,
  title,
  status,
  isNihil = false,
  previewHref,
  addLabel,
  onAdd,
  onCheckAll,
  onToggleNihil,
  importKey,
  importDisabled = false,
}: {
  tableCode: string;
  /** The instrument title, verbatim from PRD §8. */
  title: string;
  /** Absent when there is no period, so there is no table status to show. */
  status?: TableStatus;
  isNihil?: boolean;
  previewHref?: string;
  /** Names the thing being added, e.g. "Penelitian" for "+ Tambah Penelitian". */
  addLabel?: string;
  onAdd?: () => void;
  onCheckAll?: () => void;
  onToggleNihil?: () => void;
  /** `tableImportCatalog` key for this table. Omitted entirely when the table has no import spec yet. */
  importKey?: string;
  /** True when the period is locked or absent — the catalog key alone cannot tell. */
  importDisabled?: boolean;
}) {
  const hasMenu = Boolean(onCheckAll || onToggleNihil);

  return (
    // Not PageHeader: this badge is nihil-aware, which PageHeader does not forward.
    <div className="flex flex-col gap-1 pb-4">
      <p className="font-mono text-[13px] leading-[19px] text-muted-foreground">Tabel {tableCode}</p>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <h1 className="text-[22px] font-bold leading-[30px]">{title}</h1>
          {status ? <StatusBadge status={status} nihil={isNihil} /> : null}
        </div>
        <div className="flex items-center gap-2">
          {importKey ? <TableImportButton importKey={importKey} disabled={importDisabled} /> : null}
          {previewHref ? (
            <Button asChild variant="outline">
              <Link href={previewHref}>Pratinjau</Link>
            </Button>
          ) : null}
          {hasMenu ? (
            <DropdownMenu>
              <TooltipProvider>
                <Tooltip>
                  <TooltipTrigger asChild>
                    <DropdownMenuTrigger asChild>
                      <Button variant="outline" size="icon" aria-label={`Tindakan tabel ${tableCode}`}>
                        <MoreHorizontal aria-hidden />
                      </Button>
                    </DropdownMenuTrigger>
                  </TooltipTrigger>
                  <TooltipContent>{`Tindakan tabel ${tableCode}`}</TooltipContent>
                </Tooltip>
              </TooltipProvider>
              <DropdownMenuContent align="end">
                {onCheckAll ? (
                  <DropdownMenuItem onSelect={onCheckAll}>
                    <ListChecks aria-hidden /> Periksa Semua
                  </DropdownMenuItem>
                ) : null}
                {onToggleNihil ? <DropdownMenuItem onSelect={onToggleNihil}>{isNihil ? 'Batalkan Nihil' : 'Tandai Nihil'}</DropdownMenuItem> : null}
              </DropdownMenuContent>
            </DropdownMenu>
          ) : null}
          {onAdd ? (
            // `id`: the sheet this button opens closes through a router navigation that replaces
            // this element, so `EntitySheet` finds the new one by id to return focus to it.
            <Button id={workScreenAddButtonId} onClick={onAdd}>
              <Plus aria-hidden /> Tambah{addLabel ? ` ${addLabel}` : ''}
            </Button>
          ) : null}
        </div>
      </div>
    </div>
  );
}
