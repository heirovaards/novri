'use client';

import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Loader2 } from 'lucide-react';
import { validationSettingsSchema } from '@shared/schemas/settings/validation-settings.schema';
import { updateValidationSettingsAction } from '@backend/features/settings/actions/update-validation-settings.action';
import type { EwmpSksRange } from '@shared/types/prodi-settings.type';
import { useActionForm } from '../../../shared/hooks/use-action-form';
import { useUnsavedChangesGuard } from '../../../shared/hooks/use-unsaved-changes-guard';
import { FormField } from '../../../shared/components/form/form-field.component';
import { ConfirmDialog } from '../../../shared/components/overlay/confirm-dialog.component';
import { Input } from '../../../shared/components/ui/input';
import { Button } from '../../../shared/components/ui/button';
import { Alert, AlertDescription } from '../../../shared/components/ui/alert';
import { Card, CardContent, CardHeader, CardTitle } from '../../../shared/components/ui/card';

export function ValidationSettingsForm({ initial }: { initial: EwmpSksRange }) {
  const form = useForm<EwmpSksRange>({ resolver: zodResolver(validationSettingsSchema), defaultValues: initial });
  const { submit, isSubmitting, errorMessage } = useActionForm({
    form,
    action: updateValidationSettingsAction,
    successMessage: 'Pengaturan disimpan.',
    onSuccess: () => form.reset(form.getValues()),
  });
  const guard = useUnsavedChangesGuard({ isDirty: form.formState.isDirty, onDiscard: () => form.reset() });

  return (
    <>
      <Card className="max-w-md">
        <CardHeader>
          <CardTitle>Rentang Wajar Total SKS EWMP</CardTitle>
        </CardHeader>
        <CardContent>
          <form onSubmit={submit} className="flex flex-col gap-4">
            {errorMessage ? (
              <Alert variant="danger">
                <AlertDescription>{errorMessage}</AlertDescription>
              </Alert>
            ) : null}
            <FormField id="min" label="Minimum" required error={form.formState.errors.min?.message}>
              <Input id="min" type="number" {...form.register('min', { valueAsNumber: true })} />
            </FormField>
            <FormField id="max" label="Maksimum" required error={form.formState.errors.max?.message}>
              <Input id="max" type="number" {...form.register('max', { valueAsNumber: true })} />
            </FormField>
            <div className="flex justify-end">
              <Button type="submit" disabled={isSubmitting}>
                {isSubmitting ? <Loader2 aria-hidden className="size-4 animate-spin" /> : null}
                Simpan
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>
      <ConfirmDialog
        open={guard.isPrompting}
        onOpenChange={(open) => !open && guard.keepEditing()}
        title="Perubahan belum disimpan"
        description="Perubahan pada pengaturan belum disimpan. Yakin ingin meninggalkan halaman ini?"
        confirmLabel="Tinggalkan"
        cancelLabel="Tetap di halaman"
        destructive
        onConfirm={guard.discard}
      />
    </>
  );
}
