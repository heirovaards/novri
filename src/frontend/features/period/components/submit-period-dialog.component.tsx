'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { AlertTriangle, CircleAlert, CircleCheck, Loader2, Lock } from 'lucide-react';
import { toast } from 'sonner';
import { submitPeriodAction } from '@backend/features/period/actions/submit-period.action';
import type { PeriodSubmissionCheck } from '@backend/features/period/queries/get-period-submission-check.query';
import { Alert, AlertDescription } from '../../../shared/components/ui/alert';
import { Button } from '../../../shared/components/ui/button';
import { Checkbox } from '../../../shared/components/ui/checkbox';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '../../../shared/components/ui/dialog';
import { StatusBadge } from '../../../shared/components/lkps/status-badge.component';

export type SubmitPeriodDialogProps = {
  tsLabel: string;
  check: PeriodSubmissionCheck;
  open: boolean;
  onOpenChange: (open: boolean) => void;
};

/**
 * Confirmation and gap-review dialog for submitting and locking the active LKPS period
 * (PRD FR-15 AC1–AC3, DESIGN §7.9). Receives `check` from `PeriodManagementScreen` so no
 * client component imports a `*.query.ts` value across the import boundary.
 */
export function SubmitPeriodDialog({ tsLabel, check, open, onOpenChange }: SubmitPeriodDialogProps) {
  const router = useRouter();
  const [acknowledged, setAcknowledged] = useState(false);
  const [isPending, setIsPending] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const groupsWithGaps = check.incompleteByCriterion.filter((group) => group.incompleteTables.length > 0);
  const canConfirm = !isPending && (!check.hasGaps || acknowledged);

  function handleOpenChange(next: boolean) {
    if (isPending) return;
    if (!next) {
      setAcknowledged(false);
      setErrorMessage(null);
    }
    onOpenChange(next);
  }

  async function handleSubmit() {
    if (!canConfirm) return;
    setIsPending(true);
    setErrorMessage(null);
    try {
      const result = await submitPeriodAction({
        periodId: check.periodId,
        acknowledgeGaps: check.hasGaps ? acknowledged : false,
      });

      if (result.ok) {
        toast.success('LKPS diajukan dan periode dikunci.');
        setAcknowledged(false);
        setErrorMessage(null);
        onOpenChange(false);
        router.refresh();
        return;
      }

      setErrorMessage(result.message);
      toast.error(result.message);
    } finally {
      setIsPending(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent className="flex max-h-[90vh] flex-col sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>Ajukan &amp; Kunci LKPS</DialogTitle>
          <DialogDescription>
            Pemeriksaan kelengkapan periode {tsLabel} sebelum periode dikunci dan snapshot ekspor dibuat.
          </DialogDescription>
        </DialogHeader>

        {errorMessage ? (
          <Alert variant="danger">
            <CircleAlert aria-hidden />
            <AlertDescription>{errorMessage}</AlertDescription>
          </Alert>
        ) : null}

        <div className="flex flex-1 flex-col gap-4 overflow-y-auto pr-1">
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            <div className="rounded-md border border-border p-3">
              <p className="text-xs text-muted-foreground">Tabel Lengkap</p>
              <p className="mt-1 text-base font-semibold tabular-nums">
                {check.completeTables} / {check.totalTables}
              </p>
            </div>
            <div className="rounded-md border border-border p-3">
              <p className="text-xs text-muted-foreground">Menunggu Verifikasi</p>
              <p className="mt-1 text-base font-semibold tabular-nums">{check.waitingSubmittedCount}</p>
            </div>
            <div className="rounded-md border border-border p-3">
              <p className="text-xs text-muted-foreground">Peringatan</p>
              <p className="mt-1 text-sm font-semibold tabular-nums">{check.unresolvedWarningCount} peringatan belum beres</p>
            </div>
            <div className="rounded-md border border-border p-3">
              <p className="text-xs text-muted-foreground">Tanpa Bukti</p>
              <p className="mt-1 text-base font-semibold tabular-nums">{check.missingEvidenceCount}</p>
            </div>
          </div>

          <div className="rounded-md border border-border p-3">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-sm font-semibold">Identitas</h3>
              <StatusBadge status={check.identitas.overall} />
            </div>
            {check.identitas.overall !== 'complete' ? (
              <ul className="mt-2 flex flex-col gap-1.5 border-t border-border pt-2 text-sm">
                {check.identitas.parts.map((part) => (
                  <li key={part.key} className="flex items-center justify-between gap-2">
                    <span className="text-muted-foreground">{part.label}</span>
                    <StatusBadge status={part.status} />
                  </li>
                ))}
              </ul>
            ) : null}
          </div>

          {groupsWithGaps.length > 0 ? (
            <div className="flex flex-col gap-3">
              <p className="text-sm font-semibold">
                Tabel belum lengkap ({check.incompleteTableCount} dari {check.totalTables})
              </p>
              <div className="flex flex-col gap-3">
                {groupsWithGaps.map((group) => (
                  <div key={group.criterion} className="rounded-md border border-border p-3">
                    <div className="mb-2 flex items-center justify-between gap-2">
                      <h3 className="text-sm font-semibold">{group.label}</h3>
                      <span className="text-xs text-muted-foreground tabular-nums">
                        {group.completeCount}/{group.totalCount} lengkap
                      </span>
                    </div>
                    <ul className="flex flex-col divide-y divide-border text-sm">
                      {group.incompleteTables.map((table) => {
                        const details: string[] = [];
                        if (table.submittedCount > 0) details.push(`${table.submittedCount} menunggu`);
                        if (table.draftOrReturnedCount > 0) details.push(`${table.draftOrReturnedCount} draf/kembali`);
                        if (table.missingEvidenceCount > 0) details.push(`${table.missingEvidenceCount} tanpa bukti`);
                        if (table.unresolvedWarningCount > 0) details.push(`${table.unresolvedWarningCount} peringatan`);

                        return (
                          <li key={table.code} className="flex flex-wrap items-center justify-between gap-2 py-2 first:pt-0 last:pb-0">
                            <div className="min-w-0 flex-1">
                              <div className="flex items-baseline gap-2">
                                <span className="font-mono text-xs text-muted-foreground">{table.code}</span>
                                <span className="truncate font-medium">{table.title}</span>
                              </div>
                              {details.length > 0 ? (
                                <p className="mt-0.5 text-xs text-muted-foreground">{details.join(' · ')}</p>
                              ) : null}
                            </div>
                            <StatusBadge status={table.status} />
                          </li>
                        );
                      })}
                    </ul>
                  </div>
                ))}
              </div>
            </div>
          ) : !check.hasGaps ? (
            <div className="flex items-center gap-2 rounded-md bg-success-soft px-3 py-2.5 text-sm text-success-soft-fg">
              <CircleCheck aria-hidden className="size-4 shrink-0" />
              <span>Seluruh tabel dan Identitas sudah lengkap tanpa peringatan terbuka.</span>
            </div>
          ) : null}

          <Alert>
            <AlertTriangle aria-hidden className="text-warning" />
            <AlertDescription className="text-foreground">
              Setelah dikunci, data tidak dapat diubah. Hanya Admin Sistem yang dapat membuka kembali periode.
            </AlertDescription>
          </Alert>

          {check.hasGaps ? (
            <div className="flex items-start gap-2.5 rounded-md border border-border bg-muted/40 p-3">
              <Checkbox
                id="acknowledge-gaps"
                checked={acknowledged}
                onCheckedChange={(checked) => setAcknowledged(checked === true)}
                disabled={isPending}
                className="mt-0.5"
              />
              <label htmlFor="acknowledge-gaps" className="cursor-pointer text-sm leading-snug font-medium">
                Saya memahami masih ada data yang belum lengkap
              </label>
            </div>
          ) : null}
        </div>

        <DialogFooter>
          <Button type="button" variant="outline" onClick={() => handleOpenChange(false)} disabled={isPending}>
            Batal
          </Button>
          <Button type="button" onClick={handleSubmit} disabled={!canConfirm}>
            {isPending ? <Loader2 aria-hidden className="animate-spin" /> : <Lock aria-hidden className="size-4" />}
            Ajukan &amp; Kunci
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
