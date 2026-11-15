'use client';

import type { z } from 'zod';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { mahasiswaSchema } from '@shared/schemas/master/mahasiswa.schema';
import { createMahasiswaAction } from '@backend/features/master/actions/create-mahasiswa.action';
import { updateMahasiswaAction } from '@backend/features/master/actions/update-mahasiswa.action';
import type { MahasiswaDetail } from '@backend/features/master/queries/get-mahasiswa.query';
import type { AcademicYearOption } from '@backend/features/period/queries/list-academic-years.query';
import { jalurLabels } from '@shared/constants/jalur-labels';
import { mahasiswaStatusLabels } from '@shared/constants/mahasiswa-status-labels';
import type { ActionResult } from '@shared/types/action-result.type';
import { useActionForm } from '../../../shared/hooks/use-action-form';
import { FormField } from '../../../shared/components/form/form-field.component';
import { RefSelect } from '../../../shared/components/form/ref-select.component';
import { Input } from '../../../shared/components/ui/input';
import { Checkbox } from '../../../shared/components/ui/checkbox';
import { Button } from '../../../shared/components/ui/button';
import { Alert, AlertDescription } from '../../../shared/components/ui/alert';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '../../../shared/components/ui/select';

type MahasiswaFormValues = z.input<typeof mahasiswaSchema>;

export function MahasiswaForm({
  record,
  academicYears,
  onDone,
  onArchiveToggle,
}: {
  record: MahasiswaDetail | null;
  academicYears: AcademicYearOption[];
  onDone: () => void;
  onArchiveToggle?: () => void;
}) {
  const isCreate = !record;
  const form = useForm<MahasiswaFormValues>({
    resolver: zodResolver(mahasiswaSchema),
    defaultValues: {
      id: record?.id,
      nim: record?.nim ?? '',
      nama: record?.nama ?? '',
      angkatanYearId: record?.angkatanYearId ?? '',
      jalur: record?.jalur ?? 'reguler',
      isAfirmasi: record?.isAfirmasi ?? false,
      isKebutuhanKhusus: record?.isKebutuhanKhusus ?? false,
      status: record?.status ?? 'aktif',
    },
  });

  async function action(input: unknown): Promise<ActionResult<void>> {
    const result = isCreate ? await createMahasiswaAction(input) : await updateMahasiswaAction(input);
    return result.ok ? { ok: true, data: undefined, violations: result.violations } : result;
  }

  const { submit, isSubmitting, errorMessage } = useActionForm({
    form,
    action,
    successMessage: isCreate ? 'Mahasiswa ditambahkan.' : 'Mahasiswa diperbarui.',
    onSuccess: onDone,
  });

  return (
    <form onSubmit={submit} className="flex flex-col gap-4">
      {errorMessage ? (
        <Alert variant="danger">
          <AlertDescription>{errorMessage}</AlertDescription>
        </Alert>
      ) : null}
      <FormField id="nim" label="NIM" required error={form.formState.errors.nim?.message}>
        <Input id="nim" {...form.register('nim')} />
      </FormField>
      <FormField id="nama" label="Nama" required error={form.formState.errors.nama?.message}>
        <Input id="nama" {...form.register('nama')} />
      </FormField>
      <FormField id="angkatanYearId" label="Angkatan" required error={form.formState.errors.angkatanYearId?.message}>
        <RefSelect
          id="angkatanYearId"
          allowEmpty={false}
          value={form.watch('angkatanYearId')}
          onChange={(value) => form.setValue('angkatanYearId', value ?? '', { shouldValidate: true })}
          options={academicYears.map((year) => ({ id: year.id, label: year.label }))}
        />
      </FormField>
      <FormField id="jalur" label="Jalur" required error={form.formState.errors.jalur?.message}>
        <Select value={form.watch('jalur')} onValueChange={(value) => form.setValue('jalur', value as MahasiswaFormValues['jalur'], { shouldValidate: true })}>
          <SelectTrigger id="jalur" className="w-full">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {Object.entries(jalurLabels).map(([value, label]) => (
              <SelectItem key={value} value={value}>
                {label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </FormField>
      <FormField id="status" label="Status" required error={form.formState.errors.status?.message}>
        <Select value={form.watch('status')} onValueChange={(value) => form.setValue('status', value as MahasiswaFormValues['status'], { shouldValidate: true })}>
          <SelectTrigger id="status" className="w-full">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {Object.entries(mahasiswaStatusLabels).map(([value, label]) => (
              <SelectItem key={value} value={value}>
                {label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </FormField>
      <label className="flex items-center gap-2 text-sm">
        <Checkbox checked={form.watch('isAfirmasi')} onCheckedChange={(checked) => form.setValue('isAfirmasi', checked === true)} />
        Afirmasi
      </label>
      <label className="flex items-center gap-2 text-sm">
        <Checkbox checked={form.watch('isKebutuhanKhusus')} onCheckedChange={(checked) => form.setValue('isKebutuhanKhusus', checked === true)} />
        Kebutuhan Khusus
      </label>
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
