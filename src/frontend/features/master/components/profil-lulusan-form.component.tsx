'use client';

import type { z } from 'zod';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { profilLulusanSchema } from '@shared/schemas/master/profil-lulusan.schema';
import { createProfilLulusanAction } from '@backend/features/master/actions/create-profil-lulusan.action';
import { updateProfilLulusanAction } from '@backend/features/master/actions/update-profil-lulusan.action';
import type { ProfilLulusanDetail } from '@backend/features/master/queries/get-profil-lulusan.query';
import type { ActionResult } from '@shared/types/action-result.type';
import { useActionForm } from '../../../shared/hooks/use-action-form';
import { FormField } from '../../../shared/components/form/form-field.component';
import { Input } from '../../../shared/components/ui/input';
import { Textarea } from '../../../shared/components/ui/textarea';
import { Button } from '../../../shared/components/ui/button';
import { Alert, AlertDescription } from '../../../shared/components/ui/alert';

type ProfilLulusanFormValues = z.infer<typeof profilLulusanSchema>;

export function ProfilLulusanForm({
  record,
  onDone,
  onArchiveToggle,
}: {
  record: ProfilLulusanDetail | null;
  onDone: () => void;
  onArchiveToggle?: () => void;
}) {
  const isCreate = !record;
  const form = useForm<ProfilLulusanFormValues>({
    resolver: zodResolver(profilLulusanSchema),
    defaultValues: { id: record?.id, kode: record?.kode ?? '', deskripsi: record?.deskripsi ?? '' },
  });

  async function action(input: unknown): Promise<ActionResult<void>> {
    const result = isCreate ? await createProfilLulusanAction(input) : await updateProfilLulusanAction(input);
    return result.ok ? { ok: true, data: undefined, violations: result.violations } : result;
  }

  const { submit, isSubmitting, errorMessage } = useActionForm({
    form,
    action,
    successMessage: isCreate ? 'Profil Lulusan ditambahkan.' : 'Profil Lulusan diperbarui.',
    onSuccess: onDone,
  });

  return (
    <form onSubmit={submit} className="flex flex-col gap-4">
      {errorMessage ? (
        <Alert variant="danger">
          <AlertDescription>{errorMessage}</AlertDescription>
        </Alert>
      ) : null}
      <FormField id="kode" label="Kode" required help='Contoh: "PL 1"' error={form.formState.errors.kode?.message}>
        <Input id="kode" {...form.register('kode')} />
      </FormField>
      <FormField id="deskripsi" label="Deskripsi" required error={form.formState.errors.deskripsi?.message}>
        <Textarea id="deskripsi" rows={4} {...form.register('deskripsi')} />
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
