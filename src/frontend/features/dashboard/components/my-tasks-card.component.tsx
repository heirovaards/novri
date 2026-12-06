import Link from 'next/link';
import type { MyTaskRow, MyTasksResult } from '@backend/features/dashboard/queries/get-my-tasks.query';
import { Card, CardContent } from '../../../shared/components/ui/card';
import { Alert, AlertDescription } from '../../../shared/components/ui/alert';
import { StatusBadge } from '../../../shared/components/lkps/status-badge.component';
import { EmptyState } from '../../../shared/components/data/empty-state.component';
import { ListChecks } from 'lucide-react';

const SECTIONS: { key: keyof Pick<MyTasksResult, 'returned' | 'drafts' | 'missingEvidence'>; title: string }[] = [
  { key: 'returned', title: 'Dikembalikan' },
  { key: 'drafts', title: 'Draf' },
  { key: 'missingEvidence', title: 'Belum ada bukti' },
];

function TaskRow({ row }: { row: MyTaskRow }) {
  return (
    <div className="flex items-center justify-between gap-3 border-b border-border py-2 last:border-0">
      <div className="flex min-w-0 flex-col gap-0.5">
        <div className="flex items-center gap-2">
          {row.tableCode ? <span className="font-mono text-[13px] text-muted-foreground">{row.tableCode}</span> : null}
          <span className="truncate text-sm">{row.summary}</span>
        </div>
        {row.returnNoteExcerpt ? <p className="truncate text-[13px] text-muted-foreground">{row.returnNoteExcerpt}</p> : null}
      </div>
      <div className="flex shrink-0 items-center gap-3">
        <StatusBadge status={row.status} />
        <Link href={row.href} className="text-[13px] text-brand-600 underline underline-offset-2">
          Buka
        </Link>
      </div>
    </div>
  );
}

/**
 * DESIGN §7.2's "Tugas Saya" card (PRD FR-14.2) — full width, the only card for DTPR/Dosen. Three
 * sections, each row a table code, a summary, a `StatusBadge` and "Buka"; an entry can legitimately
 * appear in more than one section (a returned row missing evidence shows in both).
 */
export function MyTasksCard({ tasks }: { tasks: MyTasksResult }) {
  const isEmpty = tasks.returned.length === 0 && tasks.drafts.length === 0 && tasks.missingEvidence.length === 0;

  return (
    <Card>
      <CardContent className="flex flex-col gap-4">
        <h2 className="text-[15px] font-semibold leading-[22px]">Tugas Saya</h2>

        {tasks.pengampuNote ? (
          <Alert>
            <AlertDescription>{tasks.pengampuNote}</AlertDescription>
          </Alert>
        ) : null}

        {isEmpty ? (
          <EmptyState icon={ListChecks} message="Tidak ada tugas. Semua entri Anda sudah diajukan." />
        ) : (
          SECTIONS.map(({ key, title }) => {
            const rows = tasks[key];
            if (rows.length === 0) return null;
            return (
              <div key={key} className="flex flex-col gap-1">
                <h3 className="text-[13px] font-semibold text-muted-foreground">{title}</h3>
                {rows.map((row) => (
                  <TaskRow key={`${key}-${row.entityType}-${row.id}`} row={row} />
                ))}
              </div>
            );
          })
        )}
      </CardContent>
    </Card>
  );
}
