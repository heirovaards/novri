'use client';

import { useCallback, useState } from 'react';
import type { FieldValues, Path, UseFormReturn } from 'react-hook-form';
import { toast } from 'sonner';
import type { ActionResult, RuleViolation } from '@shared/types/action-result.type';

type EntryIntent = 'draft' | 'submit';

type UseActionFormOptions<TValues extends FieldValues, TData> = {
  form: UseFormReturn<TValues>;
  action: (input: unknown) => Promise<ActionResult<TData>>;
  onSuccess?: (data: TData) => void;
  successMessage?: string;
  /** Per-intent message, for entry forms where DESIGN §9.3 words draft and submit differently. */
  successMessageFor?: (intent: EntryIntent) => string;
};

export function useActionForm<TValues extends FieldValues, TData>({
  form,
  action,
  onSuccess,
  successMessage,
  successMessageFor,
}: UseActionFormOptions<TValues, TData>) {
  const [violations, setViolations] = useState<RuleViolation[]>([]);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [pendingIntent, setPendingIntent] = useState<EntryIntent | null>(null);
  const [warningNotes, setWarningNotes] = useState<Record<string, string>>({});
  const [highlightMissingNotes, setHighlightMissingNotes] = useState(false);

  const setWarningNote = useCallback((ruleId: string, note: string) => {
    setWarningNotes((current) => ({ ...current, [ruleId]: note }));
  }, []);

  async function onValid(values: TValues, intent?: EntryIntent) {
    setIsSubmitting(true);
    setPendingIntent(intent ?? null);
    try {
      // `intent` and `warningNotes` belong to entry forms only (TRD §9.3); other forms send values as they are.
      const input = intent ? { ...values, intent, warningNotes } : values;
      const result = await action(input);

      if (result.ok) {
        setViolations(result.violations ?? []);
        setErrorMessage(null);
        setHighlightMissingNotes(false);
        toast.success(successMessageFor && intent ? successMessageFor(intent) : (successMessage ?? 'Tersimpan.'));
        onSuccess?.(result.data);
        return;
      }

      if (result.fieldErrors) {
        for (const [field, message] of Object.entries(result.fieldErrors)) {
          form.setError(field as Path<TValues>, { message });
        }
      }
      setViolations(result.violations ?? []);
      setHighlightMissingNotes(result.code === 'WARNING_NOTE_REQUIRED');
      setErrorMessage(result.message);
      toast.error(result.message);
    } finally {
      setIsSubmitting(false);
      setPendingIntent(null);
    }
  }

  /** Entry forms: "Simpan Draf" and "Ajukan" are the same form, submitted with a different intent. */
  function submitWithIntent(intent: EntryIntent) {
    return form.handleSubmit((values) => onValid(values, intent))();
  }

  return {
    submit: form.handleSubmit((values) => onValid(values)),
    submitWithIntent,
    isSubmitting,
    pendingIntent,
    violations,
    errorMessage,
    warningNotes,
    setWarningNote,
    highlightMissingNotes,
  };
}
