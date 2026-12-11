'use client';

import { useRouter } from 'next/navigation';
import type { z } from 'zod';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { CircleAlert, Loader2, LockOpen } from 'lucide-react';
import { reopenPeriodSchema } from '@shared/schemas/period/reopen-period.schema';
import { reopenPeriodAction } from '@backend/features/period/actions/reopen-period.action';
import { useActionForm } from '../../../shared/hooks/use-action-form';
import { FormField } from '../../../shared/components/form/form-field.component';
import { Alert, AlertDescription } from '../../../shared/components/ui/alert';
import { Button } from '../../../shared/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '../../../shared/components/ui/dialog';
import { Textarea } from '../../../shared/components/ui/textarea';

type ReopenPeriodValues = z.input<typeof reopenPeriodSchema>;

export type ReopenPeriodDialogProps = {
  periodId: string;
  tsLabel: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
};

/**
 * Admin Sistem dialog to reopen a locked period with a mandatory reason of at least 10 characters
 * (PRD FR-15 AC5, DESIGN §7.9). Existing snapshots remain immutable and visible.
 */
export function ReopenPeriodDialog({ periodId, tsLabel, open, onOpenChange }: ReopenPeriodDialogProps) {
  const router = useRouter();
  const form = useForm<ReopenPeriodValues>({
    resolver: zodResolver(reopenPeriodSchema),
    defaultValues: { periodId, reason: '' },
  });

  const { submit, isSubmitting, errorMessage } = useActionForm({
    form,
    action: reopenPeriodAction,
    successMessage: 'Periode dibuka kembali.',
    onSuccess: () => {
      form.reset({ periodId, reason: '' });
      onOpenChange(false);
      router.refresh();
    },
  });

  function handleOpenChange(next: boolean) {
    if (isSubmitting) return;
    if (!next) {
      form.reset({ periodId, reason: '' });
    }
    onOpenChange(next);
  }

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Buka Kembali Periode</DialogTitle>
          <DialogDescription>
            Periode {tsLabel} akan dibuka kembali agar data LKPS dapat diubah. Snapshot yang sudah ada tetap tersimpan.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={submit} className="flex flex-col gap-4">
          {errorMessage ? (
            <Alert variant="danger">
              <CircleAlert aria-hidden />
              <AlertDescription>{errorMessage}</AlertDescription>
            </Alert>
          ) : null}

          <FormField
            id="reopen-reason"
            label="Alasan pembukaan kembali"
            required
            help="Minimal 10 karakter."
            error={form.formState.errors.reason?.message}
          >
            <Textarea rows={4} placeholder="Jelaskan alasan periode perlu dibuka kembali…" disabled={isSubmitting} {...form.register('reason')} />
          </FormField>

          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => handleOpenChange(false)} disabled={isSubmitting}>
              Batal
            </Button>
            <Button type="submit" disabled={isSubmitting}>
              {isSubmitting ? <Loader2 aria-hidden className="animate-spin" /> : <LockOpen aria-hidden className="size-4" />}
              Buka Kembali Periode
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
