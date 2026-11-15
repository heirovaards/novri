'use client';

import type { z } from 'zod';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { mitraSchema } from '@shared/schemas/master/mitra.schema';
import { createMitraAction } from '@backend/features/master/actions/create-mitra.action';
import { updateMitraAction } from '@backend/features/master/actions/update-mitra.action';
import type { MitraDetail } from '@backend/features/master/queries/get-mitra.query';
import type { RefOptionPickerItem } from '@backend/features/master/queries/list-ref-options-for-form.query';
import type { ActionResult } from '@shared/types/action-result.type';
import { useActionForm } from '../../../shared/hooks/use-action-form';
import { FormField } from '../../../shared/components/form/form-field.component';
import { RefSelect } from '../../../shared/components/form/ref-select.component';
import { Input } from '../../../shared/components/ui/input';
import { Button } from '../../../shared/components/ui/button';
import { Alert, AlertDescription } from '../../../shared/components/ui/alert';

type MitraFormValues = z.input<typeof mitraSchema>;

export function MitraForm({
  record,
  jenisOptions,
  onDone,
  onArchiveToggle,
}: {
  record: MitraDetail | null;
  jenisOptions: RefOptionPickerItem[];
  onDone: () => void;
  onArchiveToggle?: () => void;
}) {
  const isCreate = !record;
  const form = useForm<MitraFormValues>({
    resolver: zodResolver(mitraSchema),
    defaultValues: { id: record?.id, nama: record?.nama ?? '', jenisId: record?.jenisId ?? null, negara: record?.negara ?? 'Indonesia' },
  });

  async function action(input: unknown): Promise<ActionResult<void>> {
    const result = isCreate ? await createMitraAction(input) : await updateMitraAction(input);
    return result.ok ? { ok: true, data: undefined, violations: result.violations } : result;
  }

  const { submit, isSubmitting, errorMessage } = useActionForm({
    form,
    action,
    successMessage: isCreate ? 'Mitra ditambahkan.' : 'Mitra diperbarui.',
    onSuccess: onDone,
  });

  return (
    <form onSubmit={submit} className="flex flex-col gap-4">
      {errorMessage ? (
        <Alert variant="danger">
          <AlertDescription>{errorMessage}</AlertDescription>
        </Alert>
      ) : null}
      <FormField id="nama" label="Nama" required error={form.formState.errors.nama?.message}>
        <Input id="nama" {...form.register('nama')} />
      </FormField>
      <FormField id="jenisId" label="Jenis" error={form.formState.errors.jenisId?.message}>
        <RefSelect
          id="jenisId"
          value={form.watch('jenisId') ?? null}
          onChange={(value) => form.setValue('jenisId', value, { shouldValidate: true })}
          options={jenisOptions.map((option) => ({ id: option.id, label: option.label }))}
        />
      </FormField>
      <FormField id="negara" label="Negara" required error={form.formState.errors.negara?.message}>
        <Input id="negara" {...form.register('negara')} />
      </FormField>
      <div className="flex items-center justify-between gap-2 border-t border-border pt-4">
        {onArchiveToggle ? (
          <Button type="button" variant="outline" onClick={onArchiveToggle}>
            {record?.active ? 'Arsipkan' : 'Pulihkan'}
          </Button>
        ) : (
          <span />
        )}
        <Button type="submit" disabled={isSubmitting}>
          Simpan
        </Button>
      </div>
    </form>
  );
}
