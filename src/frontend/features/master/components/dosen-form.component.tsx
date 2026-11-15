'use client';

import type { z } from 'zod';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { dosenSchema } from '@shared/schemas/master/dosen.schema';
import { createDosenAction } from '@backend/features/master/actions/create-dosen.action';
import { updateDosenAction } from '@backend/features/master/actions/update-dosen.action';
import type { DosenDetail } from '@backend/features/master/queries/get-dosen.query';
import type { RefOptionPickerItem } from '@backend/features/master/queries/list-ref-options-for-form.query';
import type { ResolvedYear } from '@shared/types/period.type';
import type { ActionResult } from '@shared/types/action-result.type';
import { useActionForm } from '../../../shared/hooks/use-action-form';
import { FormField } from '../../../shared/components/form/form-field.component';
import { Input } from '../../../shared/components/ui/input';
import { Button } from '../../../shared/components/ui/button';
import { Alert, AlertDescription } from '../../../shared/components/ui/alert';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '../../../shared/components/ui/select';
import { DosenYearStatusFields } from './dosen-year-status-fields.component';

type DosenFormValues = z.input<typeof dosenSchema>;

const NONE_VALUE = '__none__';
const PENDIDIKAN_TERAKHIR_OPTIONS = ['S1', 'S2', 'S3', 'Sp-1', 'Sp-2', 'Profesi'] as const;
const JABATAN_FUNGSIONAL_OPTIONS = ['Tenaga Pengajar', 'Asisten Ahli', 'Lektor', 'Lektor Kepala', 'Guru Besar'] as const;

export function DosenForm({
  record,
  years,
  jabatanStrukturalOptions,
  onDone,
  onArchiveToggle,
}: {
  record: DosenDetail | null;
  years: ResolvedYear[];
  jabatanStrukturalOptions: RefOptionPickerItem[];
  onDone: () => void;
  onArchiveToggle?: () => void;
}) {
  const isCreate = !record;
  const form = useForm<DosenFormValues>({
    resolver: zodResolver(dosenSchema),
    defaultValues: {
      id: record?.id,
      nidn: record?.nidn ?? '',
      nama: record?.nama ?? '',
      pendidikanTerakhir: (record?.pendidikanTerakhir as DosenFormValues['pendidikanTerakhir']) ?? null,
      jabatanFungsional: (record?.jabatanFungsional as DosenFormValues['jabatanFungsional']) ?? null,
      yearStatuses: years.map((year) => {
        const existing = record?.yearStatuses.find((status) => status.academicYearId === year.id);
        return { academicYearId: year.id, isDtpr: existing?.isDtpr ?? false, jabatanStrukturalId: existing?.jabatanStrukturalId ?? null };
      }),
    },
  });

  async function action(input: unknown): Promise<ActionResult<void>> {
    const result = isCreate ? await createDosenAction(input) : await updateDosenAction(input);
    return result.ok ? { ok: true, data: undefined, violations: result.violations } : result;
  }

  const { submit, isSubmitting, errorMessage } = useActionForm({
    form,
    action,
    successMessage: isCreate ? 'Dosen ditambahkan.' : 'Dosen diperbarui.',
    onSuccess: onDone,
  });

  return (
    <form onSubmit={submit} className="flex flex-col gap-4">
      {errorMessage ? (
        <Alert variant="danger">
          <AlertDescription>{errorMessage}</AlertDescription>
        </Alert>
      ) : null}
      <FormField id="nidn" label="NIDN" required help="8–16 digit angka." error={form.formState.errors.nidn?.message}>
        <Input id="nidn" {...form.register('nidn')} />
      </FormField>
      <FormField id="nama" label="Nama" required error={form.formState.errors.nama?.message}>
        <Input id="nama" {...form.register('nama')} />
      </FormField>
      <FormField id="pendidikanTerakhir" label="Pendidikan Terakhir" error={form.formState.errors.pendidikanTerakhir?.message}>
        <Select
          value={form.watch('pendidikanTerakhir') ?? NONE_VALUE}
          onValueChange={(value) => form.setValue('pendidikanTerakhir', value === NONE_VALUE ? null : (value as DosenFormValues['pendidikanTerakhir']), { shouldValidate: true })}
        >
          <SelectTrigger id="pendidikanTerakhir" className="w-full">
            <SelectValue placeholder="Pilih…" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={NONE_VALUE}>—</SelectItem>
            {PENDIDIKAN_TERAKHIR_OPTIONS.map((option) => (
              <SelectItem key={option} value={option}>
                {option}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </FormField>
      <FormField id="jabatanFungsional" label="Jabatan Fungsional" error={form.formState.errors.jabatanFungsional?.message}>
        <Select
          value={form.watch('jabatanFungsional') ?? NONE_VALUE}
          onValueChange={(value) => form.setValue('jabatanFungsional', value === NONE_VALUE ? null : (value as DosenFormValues['jabatanFungsional']), { shouldValidate: true })}
        >
          <SelectTrigger id="jabatanFungsional" className="w-full">
            <SelectValue placeholder="Pilih…" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={NONE_VALUE}>—</SelectItem>
            {JABATAN_FUNGSIONAL_OPTIONS.map((option) => (
              <SelectItem key={option} value={option}>
                {option}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </FormField>
      <div className="flex flex-col gap-1.5">
        <span className="text-[13px] font-semibold text-foreground">Status per Tahun Akademik</span>
        <DosenYearStatusFields
          years={years}
          value={form.watch('yearStatuses') ?? []}
          onChange={(next) => form.setValue('yearStatuses', next, { shouldValidate: true })}
          jabatanStrukturalOptions={jabatanStrukturalOptions}
        />
      </div>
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
