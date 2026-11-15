'use client';

import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { refOptionSchema } from '@shared/schemas/admin/ref-option.schema';
import { createRefOptionAction } from '@backend/features/admin/actions/create-ref-option.action';
import { updateRefOptionAction } from '@backend/features/admin/actions/update-ref-option.action';
import type { RefOptionType } from '@shared/constants/ref-option-type-labels';
import type { RefOptionRow } from '@backend/features/admin/queries/list-ref-options.query';
import type { ActionResult } from '@shared/types/action-result.type';
import { useActionForm } from '../../../shared/hooks/use-action-form';
import { FormField } from '../../../shared/components/form/form-field.component';
import { Input } from '../../../shared/components/ui/input';
import { Button } from '../../../shared/components/ui/button';
import { Alert, AlertDescription } from '../../../shared/components/ui/alert';

type RefOptionFormValues = { id?: string; type: RefOptionType; label: string; defaultSks?: number };

export function RefOptionForm({ type, option, onDone }: { type: RefOptionType; option: RefOptionRow | null; onDone: () => void }) {
  const isCreate = !option;
  const form = useForm<RefOptionFormValues>({
    resolver: zodResolver(refOptionSchema),
    defaultValues: { id: option?.id, type, label: option?.label ?? '', defaultSks: option?.defaultSks ?? undefined },
  });

  async function action(input: unknown): Promise<ActionResult<void>> {
    const result = isCreate ? await createRefOptionAction(input) : await updateRefOptionAction(input);
    return result.ok ? { ok: true, data: undefined, violations: result.violations } : result;
  }

  const { submit, isSubmitting, errorMessage } = useActionForm({
    form,
    action,
    successMessage: isCreate ? 'Opsi ditambahkan.' : 'Opsi diperbarui.',
    onSuccess: onDone,
  });

  return (
    <form onSubmit={submit} className="flex flex-col gap-4">
      {errorMessage ? (
        <Alert variant="danger">
          <AlertDescription>{errorMessage}</AlertDescription>
        </Alert>
      ) : null}
      <FormField id="label" label="Label" required error={form.formState.errors.label?.message}>
        <Input id="label" {...form.register('label')} />
      </FormField>
      {type === 'jabatan_struktural' ? (
        <FormField id="defaultSks" label="SKS Manajemen" error={form.formState.errors.defaultSks?.message}>
          <Input id="defaultSks" type="number" {...form.register('defaultSks', { valueAsNumber: true })} />
        </FormField>
      ) : null}
      <div className="flex justify-end">
        <Button type="submit" disabled={isSubmitting}>
          Simpan
        </Button>
      </div>
    </form>
  );
}
