'use client';

import { useState } from 'react';
import type { z } from 'zod';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { mitraSchema } from '@shared/schemas/master/mitra.schema';
import { createMitraAction } from '@backend/features/master/actions/create-mitra.action';
import type { RefOptionPickerItem } from '@backend/features/master/queries/list-ref-options-for-form.query';
import { useActionForm } from '../../../shared/hooks/use-action-form';
import { FormField } from '../../../shared/components/form/form-field.component';
import { RefSelect } from '../../../shared/components/form/ref-select.component';
import type { PickerOption } from '../../../shared/components/form/option-picker.component';
import { Input } from '../../../shared/components/ui/input';
import { Alert, AlertDescription } from '../../../shared/components/ui/alert';
import { Button } from '../../../shared/components/ui/button';
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '../../../shared/components/ui/dialog';

type MitraFormValues = z.input<typeof mitraSchema>;

/**
 * The inline "Tambah mitra baru" dialog the Mitra `OptionPicker` offers (PRD §8.24, Kaprodi/
 * Admin Prodi only). `MitraForm` (master data CRUD) isn't reused here: it edits an existing
 * Mitra and reports only `onDone`, with no way to hand back the created row — this dialog needs
 * the new {id, nama} to pre-select it in the picker, not a success toast alone.
 */
export function TambahMitraDialog({
  open,
  onOpenChange,
  jenisOptions,
  onCreated,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  jenisOptions: RefOptionPickerItem[];
  onCreated: (mitra: PickerOption) => void;
}) {
  const [nama, setNama] = useState('');
  const form = useForm<MitraFormValues>({ resolver: zodResolver(mitraSchema), defaultValues: { nama: '', jenisId: null, negara: 'Indonesia' } });

  const { submit, isSubmitting, errorMessage } = useActionForm({
    form,
    action: createMitraAction,
    successMessage: 'Mitra ditambahkan.',
    onSuccess: (data) => {
      onCreated({ id: data.id, label: nama.trim() });
      handleOpenChange(false);
    },
  });

  function handleOpenChange(next: boolean) {
    if (!next) {
      form.reset({ nama: '', jenisId: null, negara: 'Indonesia' });
      setNama('');
    }
    onOpenChange(next);
  }

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Tambah Mitra Baru</DialogTitle>
        </DialogHeader>
        <form onSubmit={submit} className="flex flex-col gap-4">
          {errorMessage ? (
            <Alert variant="danger">
              <AlertDescription>{errorMessage}</AlertDescription>
            </Alert>
          ) : null}
          <FormField id="mitra-nama" label="Nama" required error={form.formState.errors.nama?.message}>
            <Input
              id="mitra-nama"
              {...form.register('nama')}
              onChange={(event) => {
                setNama(event.target.value);
                form.setValue('nama', event.target.value, { shouldValidate: true });
              }}
            />
          </FormField>
          <FormField id="mitra-jenis" label="Jenis" error={form.formState.errors.jenisId?.message}>
            <RefSelect
              id="mitra-jenis"
              value={form.watch('jenisId') ?? null}
              onChange={(value) => form.setValue('jenisId', value, { shouldValidate: true })}
              options={jenisOptions.map((option) => ({ id: option.id, label: option.label }))}
            />
          </FormField>
          <FormField id="mitra-negara" label="Negara" required error={form.formState.errors.negara?.message}>
            <Input id="mitra-negara" {...form.register('negara')} />
          </FormField>
          <DialogFooter>
            <Button type="submit" disabled={isSubmitting}>
              Tambah
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
