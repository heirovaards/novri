'use client';

import { cn } from 'cn';
import { CircleAlert, Info, TriangleAlert } from 'lucide-react';
import type { RuleViolation } from '@shared/types/action-result.type';
import { Textarea } from '../ui/textarea';

const NOTE_MIN_LENGTH = 5;

export type ValidationSummaryProps = {
  violations: RuleViolation[];
  /** Keyed by rule id, matching `entryIntentSchema.warningNotes`. */
  warningNotes: Record<string, string>;
  onWarningNoteChange: (ruleId: string, note: string) => void;
  /** Set after a submit the server rejected with `WARNING_NOTE_REQUIRED`. */
  highlightMissingNotes?: boolean;
  /** Muted info lines for checks that were skipped, per DESIGN §6.3. */
  hints?: string[];
  onFocusField?: (field: string) => void;
  ref?: React.Ref<HTMLDivElement>;
};

export function ValidationSummary({
  violations,
  warningNotes,
  onWarningNoteChange,
  highlightMissingNotes = false,
  hints = [],
  onFocusField,
  ref,
}: ValidationSummaryProps) {
  const errors = violations.filter((violation) => violation.severity === 'error');
  const warnings = violations.filter((violation) => violation.severity === 'warning');

  if (errors.length === 0 && warnings.length === 0 && hints.length === 0) return null;

  return (
    // tabIndex so the caller can move focus here on a failed submit (DESIGN §11.6).
    <div ref={ref} tabIndex={-1} role="alert" className="flex flex-col gap-3 outline-none">
      {errors.length > 0 ? (
        <section className="rounded-md bg-danger-soft px-4 py-3 text-danger-soft-fg">
          <h3 className="flex items-center gap-2 text-sm font-semibold">
            <CircleAlert aria-hidden className="size-4 shrink-0" />
            {errors.length} galat harus diperbaiki sebelum diajukan
          </h3>
          <ul className="mt-2 flex flex-col gap-1 text-[13px] leading-[19px]">
            {errors.map((violation) => (
              <li key={`${violation.ruleId}-${violation.field ?? ''}-${violation.message}`}>
                {violation.field && onFocusField ? (
                  <button type="button" onClick={() => onFocusField(violation.field as string)} className="text-left underline-offset-4 hover:underline">
                    {violation.message}
                  </button>
                ) : (
                  violation.message
                )}
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      {warnings.length > 0 ? (
        <section className="rounded-md bg-warning-soft px-4 py-3 text-warning-soft-fg">
          <h3 className="flex items-center gap-2 text-sm font-semibold">
            <TriangleAlert aria-hidden className="size-4 shrink-0" />
            {warnings.length} peringatan memerlukan catatan
          </h3>
          <ul className="mt-2 flex flex-col gap-3">
            {warnings.map((violation) => {
              const note = warningNotes[violation.ruleId] ?? '';
              const isMissing = highlightMissingNotes && note.trim().length < NOTE_MIN_LENGTH;
              const noteId = `warning-note-${violation.ruleId}`;

              return (
                <li key={violation.ruleId} className="flex flex-col gap-1.5">
                  <p className="text-[13px] leading-[19px]">{violation.message}</p>
                  <label htmlFor={noteId} className="text-[13px] font-semibold">
                    Catatan untuk Kaprodi
                  </label>
                  <Textarea
                    id={noteId}
                    rows={2}
                    value={note}
                    aria-invalid={isMissing}
                    aria-describedby={isMissing ? `${noteId}-error` : undefined}
                    onChange={(event) => onWarningNoteChange(violation.ruleId, event.target.value)}
                    className={cn('bg-card text-foreground', isMissing && 'border-destructive')}
                  />
                  {isMissing ? (
                    <p id={`${noteId}-error`} className="text-[13px] leading-[19px] text-destructive">
                      Catatan minimum {NOTE_MIN_LENGTH} karakter.
                    </p>
                  ) : null}
                </li>
              );
            })}
          </ul>
        </section>
      ) : null}

      {hints.length > 0 ? (
        <ul className="flex flex-col gap-1">
          {hints.map((hint) => (
            <li key={hint} className="flex items-center gap-2 text-[13px] leading-[19px] text-muted-foreground">
              <Info aria-hidden className="size-3.5 shrink-0" />
              {hint}
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}
