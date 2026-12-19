'use client';

import { useState } from 'react';
import { CircleAlert, ExternalLink, Loader2, TriangleAlert } from 'lucide-react';
import type { VerificationDetail } from '@backend/features/verification/queries/get-verification-detail.query';
import { formatFileSize } from '@shared/format/format-file-size';
import { formatDateTimeId } from '@shared/format/format-date-time-id';
import { Button } from '../../../shared/components/ui/button';
import { Alert, AlertDescription } from '../../../shared/components/ui/alert';
import { StatusBadge } from '../../../shared/components/lkps/status-badge.component';
import { HistoryDrawer } from '../../../shared/components/lkps/history-drawer.component';

/** Evidence arrives flat; Tabel 1.B's three named slots are grouped by their own `slotLabel`. */
function groupBySlot(evidence: VerificationDetail['evidence']): { slot: string; slotLabel: string; files: VerificationDetail['evidence'] }[] {
  const groups = new Map<string, { slot: string; slotLabel: string; files: VerificationDetail['evidence'] }>();
  for (const file of evidence) {
    const group = groups.get(file.slot) ?? { slot: file.slot, slotLabel: file.slotLabel, files: [] };
    group.files.push(file);
    groups.set(file.slot, group);
  }
  return [...groups.values()];
}

export function VerificationDetailPanel({
  detail,
  isPending,
  errorMessage,
  onVerify,
  onReturn,
}: {
  detail: VerificationDetail;
  isPending?: boolean;
  errorMessage?: string | null;
  onVerify: () => void;
  onReturn: () => void;
}) {
  const [isHistoryOpen, setIsHistoryOpen] = useState(false);
  const evidenceGroups = groupBySlot(detail.evidence);

  return (
    <section
      aria-label="Detail entri verifikasi"
      className="flex w-full flex-col gap-4 rounded-md border border-border bg-card p-4 lg:w-[360px] lg:shrink-0 xl:w-[480px]"
    >
      <header className="flex flex-col gap-2">
        <div className="flex items-start justify-between gap-2">
          <h2 className="text-base font-semibold">{detail.summary}</h2>
          <StatusBadge status={detail.status} />
        </div>
        <div className="flex flex-wrap items-center gap-2 text-[13px] leading-[19px] text-muted-foreground">
          {detail.tableCodes.map((code) => (
            <span key={code} className="rounded-full border border-border px-2 py-0.5 font-mono text-xs">
              {code}
            </span>
          ))}
          <span>{detail.ownerName}</span>
          {detail.submittedAt ? <span>· Diajukan {formatDateTimeId(detail.submittedAt)}</span> : null}
        </div>
      </header>

      {errorMessage ? (
        <Alert variant="danger">
          <CircleAlert aria-hidden />
          <AlertDescription>{errorMessage}</AlertDescription>
        </Alert>
      ) : null}

      <dl className="flex flex-col gap-2">
        {detail.fields.map((field) => (
          <div key={field.key} className="grid grid-cols-1 gap-1 text-sm sm:grid-cols-[150px_1fr] sm:gap-2">
            <dt className="text-muted-foreground">{field.label}</dt>
            <dd className="break-words">{field.value ?? '—'}</dd>
          </div>
        ))}
      </dl>

      <section className="flex flex-col gap-2">
        <h3 className="text-[13px] font-semibold">Bukti</h3>
        {evidenceGroups.length === 0 ? (
          <p className="text-[13px] leading-[19px] text-muted-foreground">—</p>
        ) : (
          evidenceGroups.map((group) => (
            <div key={group.slot} className="flex flex-col gap-1">
              <p className="text-[13px] leading-[19px] text-muted-foreground">{group.slotLabel}</p>
              <ul className="flex flex-col gap-1">
                {group.files.map((file) => (
                  <li key={file.fileId}>
                    <a
                      href={`/api/files/${file.fileId}`}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1.5 text-sm text-primary underline-offset-4 hover:underline"
                    >
                      <ExternalLink aria-hidden className="size-3.5 shrink-0" />
                      {file.name}
                      <span className="text-muted-foreground">({formatFileSize(file.sizeBytes)})</span>
                    </a>
                  </li>
                ))}
              </ul>
            </div>
          ))
        )}
      </section>

      {detail.warningNotes.length > 0 ? (
        <section className="flex flex-col gap-2">
          <h3 className="flex items-center gap-2 text-[13px] font-semibold">
            <TriangleAlert aria-hidden className="size-3.5 shrink-0" />
            Catatan peringatan
          </h3>
          <ul className="flex flex-col gap-2">
            {detail.warningNotes.map((note) => (
              <li key={note.ruleId} className="rounded-md bg-warning-soft px-3 py-2 text-[13px] leading-[19px] text-warning-soft-fg">
                <span className="font-mono text-xs">{note.ruleId}</span>
                <p>{note.note}</p>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border pt-3">
        <Button variant="ghost" onClick={() => setIsHistoryOpen(true)}>
          Riwayat
        </Button>
        <div className="flex items-center gap-2">
          <Button variant="outline" onClick={onReturn} disabled={isPending}>
            Kembalikan
          </Button>
          <Button onClick={onVerify} disabled={isPending}>
            {isPending ? <Loader2 aria-hidden className="animate-spin" /> : null}
            Verifikasi
          </Button>
        </div>
      </div>

      <HistoryDrawer open={isHistoryOpen} onOpenChange={setIsHistoryOpen} entries={detail.history} />
    </section>
  );
}
