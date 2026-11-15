'use client';

import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { validationSettingsSchema } from '@shared/schemas/settings/validation-settings.schema';
import { updateValidationSettingsAction } from '@backend/features/settings/actions/update-validation-settings.action';
import type { EwmpSksRange } from '@backend/features/settings/queries/get-validation-settings.query';
import { useActionForm } from '../../../shared/hooks/use-action-form';
import { FormField } from '../../../shared/components/form/form-field.component';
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
  });

  return (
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
              Simpan
            </Button>
          </div>
        </form>
      </CardContent>
    </Card>
  );
}
