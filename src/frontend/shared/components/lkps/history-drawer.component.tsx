import type { EntryHistoryRow } from '@backend/features/audit/queries/get-entry-history.query';
import { auditActionLabels } from '@shared/constants/audit-action-labels';
import { formatDateTimeId } from '@shared/format/format-date-time-id';
import { Sheet, SheetContent, SheetHeader, SheetTitle } from '../ui/sheet';
import { AuditDiffList } from '../../../features/audit/components/audit-diff-list.component';

function initials(name: string): string {
  return name
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase())
    .join('');
}

export function HistoryDrawer({ open, onOpenChange, entries }: { open: boolean; onOpenChange: (open: boolean) => void; entries: EntryHistoryRow[] }) {
  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent style={{ maxWidth: 480 }} className="flex w-full flex-col gap-0 p-0 sm:max-w-none">
        <SheetHeader className="border-b border-border px-6 py-4">
          <SheetTitle>Riwayat</SheetTitle>
        </SheetHeader>
        <div className="flex-1 overflow-y-auto px-6 py-4">
          {entries.length === 0 ? (
            <p className="text-sm text-muted-foreground">Belum ada riwayat.</p>
          ) : (
            <ol className="flex flex-col gap-4">
              {entries.map((entry) => (
                <li key={entry.id} className="flex gap-3">
                  <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-brand-100 text-xs font-semibold text-brand-800">
                    {entry.actorName ? initials(entry.actorName) : '—'}
                  </span>
                  <div className="flex flex-col gap-1">
                    <p className="text-sm">
                      <span className="font-medium">{entry.actorName ?? 'Sistem'}</span> · {auditActionLabels[entry.action] ?? entry.action}
                    </p>
                    <p className="text-[13px] text-muted-foreground">{formatDateTimeId(entry.at)}</p>
                    {entry.action === 'update' ? (
                      <AuditDiffList before={entry.before as Record<string, unknown> | null} after={entry.after as Record<string, unknown> | null} />
                    ) : null}
                  </div>
                </li>
              ))}
            </ol>
          )}
        </div>
      </SheetContent>
    </Sheet>
  );
}
