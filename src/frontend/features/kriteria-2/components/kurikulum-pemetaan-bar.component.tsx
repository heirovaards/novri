'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { CircleAlert, Loader2, Send, Undo2 } from 'lucide-react';
import { toast } from 'sonner';
import type { EntryStatus } from '@shared/types/entry-status.type';
import type { RuleViolation } from '@shared/types/action-result.type';
import { submitKurikulumPemetaanAction } from '@backend/features/kriteria-2/actions/submit-kurikulum-pemetaan.action';
import { StatusBadge } from '../../../shared/components/lkps/status-badge.component';
import { Button } from '../../../shared/components/ui/button';
import { Alert, AlertDescription } from '../../../shared/components/ui/alert';
import { ValidationSummary } from '../../../shared/components/lkps/validation-summary.component';

export type KurikulumPemetaanBarProps = {
  /** `null` before the first cell toggle ever happens — "Ajukan Pemetaan" has nothing to submit yet. */
  id: string | null;
  status: EntryStatus;
  rowVersion: number;
  returnNote: string | null;
  mk: { mapped: number; total: number };
  pl: { total: number };
  cpl: { mapped: number; total: number };
  cpmk: { mapped: number; total: number };
  /** V-23's current message, or `null` when every category is fully mapped. */
  warningNote: string | null;
  /** Whether this caller holds Kaprodi/Admin Prodi (PRD §8.16: "Ajukan Pemetaan" is theirs only). */
  canSubmit: boolean;
  /** The period is locked: the button is hidden even for a caller who could otherwise submit. */
  readOnly?: boolean;
};

/**
 * TRD §7.6, DESIGN §7.7: identical on 2.B.1, 2.B.2 and 2.B.3. Every screen fetches
 * `getKurikulumPemetaanQuery` itself (a frontend file may only import a `*.query.ts` from inside
 * a `*.screen.tsx`, CLAUDE.md §4's import table) and passes the result down as these plain props,
 * so the bar itself never touches backend queries.
 */
export function KurikulumPemetaanBar({ id, status, rowVersion, returnNote, mk, pl, cpl, cpmk, warningNote, canSubmit, readOnly = false }: KurikulumPemetaanBarProps) {
  const router = useRouter();
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [warningNotes, setWarningNotes] = useState<Record<string, string>>({});
  const [highlightMissingNotes, setHighlightMissingNotes] = useState(false);

  // V-23 is the one warning rule `kurikulum_pemetaan` ever registers (the PRD's "one combined
  // warning" decision), so its rule id is fixed here rather than carried as a prop.
  const violations: RuleViolation[] = warningNote ? [{ ruleId: 'V-23', severity: 'warning', message: warningNote }] : [];

  async function handleSubmit(): Promise<void> {
    if (!id) return;
    setIsSubmitting(true);
    setErrorMessage(null);
    try {
      const result = await submitKurikulumPemetaanAction({ id, rowVersion, warningNotes });
      if (result.ok) {
        setHighlightMissingNotes(false);
        toast.success(result.data.status === 'verified' ? 'Pemetaan Kurikulum diverifikasi.' : 'Pemetaan Kurikulum diajukan.');
        router.refresh();
        return;
      }
      setHighlightMissingNotes(result.code === 'WARNING_NOTE_REQUIRED');
      setErrorMessage(result.message);
      toast.error(result.message);
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <div className="flex flex-col gap-2 rounded-md border border-border bg-background p-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3">
          <StatusBadge status={status} />
          <span className="text-sm text-muted-foreground">
            {mk.mapped} / {mk.total} mata kuliah · {pl.total} PL · {cpl.mapped} / {cpl.total} CPL · {cpmk.mapped} / {cpmk.total} CPMK
          </span>
          {/* A viewer who can't submit (no ValidationSummary below) still sees the warning here;
              a submitter sees it once, in ValidationSummary's own note-taking section instead. */}
          {warningNote && !(canSubmit && !readOnly) ? (
            <span className="inline-flex items-center gap-1 text-sm text-warning">
              <CircleAlert aria-hidden className="size-4" />
              {warningNote}
            </span>
          ) : null}
        </div>
        {canSubmit && !readOnly ? (
          <Button type="button" onClick={handleSubmit} disabled={isSubmitting || !id}>
            {isSubmitting ? <Loader2 aria-hidden className="animate-spin" /> : <Send aria-hidden />}
            Ajukan Pemetaan
          </Button>
        ) : null}
      </div>
      {canSubmit && !readOnly ? (
        <ValidationSummary violations={violations} warningNotes={warningNotes} onWarningNoteChange={(ruleId, note) => setWarningNotes((current) => ({ ...current, [ruleId]: note }))} highlightMissingNotes={highlightMissingNotes} />
      ) : null}
      {returnNote ? (
        <Alert variant="danger">
          <Undo2 aria-hidden />
          <AlertDescription>{returnNote}</AlertDescription>
        </Alert>
      ) : null}
      {errorMessage ? (
        <Alert variant="danger">
          <CircleAlert aria-hidden />
          <AlertDescription>{errorMessage}</AlertDescription>
        </Alert>
      ) : null}
    </div>
  );
}
