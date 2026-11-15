'use client';

import { useState } from 'react';
import type { z } from 'zod';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { mataKuliahSchema } from '@shared/schemas/master/mata-kuliah.schema';
import { createMataKuliahAction } from '@backend/features/master/actions/create-mata-kuliah.action';
import { updateMataKuliahAction } from '@backend/features/master/actions/update-mata-kuliah.action';
import type { MataKuliahDetail } from '@backend/features/master/queries/get-mata-kuliah.query';
import { searchDosenOptionsQuery } from '@backend/features/master/queries/search-dosen-options.query';
import type { ActionResult } from '@shared/types/action-result.type';
import { useActionForm } from '../../../shared/hooks/use-action-form';
import { FormField } from '../../../shared/components/form/form-field.component';
import { NumberInput } from '../../../shared/components/form/number-input.component';
import { PersonPicker } from '../../../shared/components/form/person-picker.component';
import type { PersonOption } from '../../../shared/components/form/person-picker.component';
import { Input } from '../../../shared/components/ui/input';
import { Button } from '../../../shared/components/ui/button';
import { Alert, AlertDescription } from '../../../shared/components/ui/alert';

type MataKuliahFormValues = z.input<typeof mataKuliahSchema>;

export function MataKuliahForm({
  record,
  onDone,
  onArchiveToggle,
}: {
  record: MataKuliahDetail | null;
  onDone: () => void;
  onArchiveToggle?: () => void;
}) {
  const isCreate = !record;
  const form = useForm<MataKuliahFormValues>({
    resolver: zodResolver(mataKuliahSchema),
    defaultValues: {
      id: record?.id,
      kode: record?.kode ?? '',
      nama: record?.nama ?? '',
      sks: record?.sks ?? 2,
      semester: record?.semester ?? 1,
      pengampuDosenIds: record?.pengampu.map((dosen) => dosen.id) ?? [],
    },
  });
  const [pengampu, setPengampu] = useState<PersonOption[]>(record?.pengampu.map((dosen) => ({ id: dosen.id, name: dosen.nama, code: dosen.nidn })) ?? []);

  async function action(input: unknown): Promise<ActionResult<void>> {
    const result = isCreate ? await createMataKuliahAction(input) : await updateMataKuliahAction(input);
    return result.ok ? { ok: true, data: undefined, violations: result.violations } : result;
  }

  const { submit, isSubmitting, errorMessage } = useActionForm({
    form,
    action,
    successMessage: isCreate ? 'Mata Kuliah ditambahkan.' : 'Mata Kuliah diperbarui.',
    onSuccess: onDone,
  });

  return (
    <form onSubmit={submit} className="flex flex-col gap-4">
      {errorMessage ? (
        <Alert variant="danger">
          <AlertDescription>{errorMessage}</AlertDescription>
        </Alert>
      ) : null}
      <FormField id="kode" label="Kode" required error={form.formState.errors.kode?.message}>
        <Input id="kode" {...form.register('kode')} />
      </FormField>
      <FormField id="nama" label="Nama" required error={form.formState.errors.nama?.message}>
        <Input id="nama" {...form.register('nama')} />
      </FormField>
      <FormField id="sks" label="SKS" required help="1–8." error={form.formState.errors.sks?.message}>
        <NumberInput id="sks" value={form.watch('sks')} onChange={(value) => form.setValue('sks', value ?? 0, { shouldValidate: true })} />
      </FormField>
      <FormField id="semester" label="Semester" required help="1–14." error={form.formState.errors.semester?.message}>
        <NumberInput id="semester" value={form.watch('semester')} onChange={(value) => form.setValue('semester', value ?? 0, { shouldValidate: true })} />
      </FormField>
      <FormField id="pengampuDosenIds" label="Pengampu" error={form.formState.errors.pengampuDosenIds?.message}>
        <PersonPicker
          multiple
          value={pengampu}
          onChange={(next) => {
            setPengampu(next);
            form.setValue('pengampuDosenIds', next.map((person) => person.id), { shouldValidate: true });
          }}
          onSearch={(search) => searchDosenOptionsQuery(search).then((rows) => rows.map((row) => ({ id: row.id, name: row.nama, code: row.nidn })))}
          placeholder="Cari nama atau NIDN…"
        />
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
