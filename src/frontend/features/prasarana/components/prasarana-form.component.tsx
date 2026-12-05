'use client';

import { useRef, useState } from 'react';
import type { z } from 'zod';
import { useForm, useWatch } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { prasaranaSchema } from '@shared/schemas/prasarana/prasarana.schema';
import type { FileRef } from '@shared/types/file-ref.type';
import { createPrasaranaAction } from '@backend/features/prasarana/actions/create-prasarana.action';
import { updatePrasaranaAction } from '@backend/features/prasarana/actions/update-prasarana.action';
import type { PrasaranaDetail } from '@backend/features/prasarana/queries/get-prasarana.query';
import type { PrasaranaUsage } from '@backend/features/prasarana/queries/list-prasarana-by-usage.query';
import { useActionForm } from '../../../shared/hooks/use-action-form';
import { useUnsavedChangesGuard } from '../../../shared/hooks/use-unsaved-changes-guard';
import { FormField } from '../../../shared/components/form/form-field.component';
import { NumberInput } from '../../../shared/components/form/number-input.component';
import { EvidenceUploader } from '../../../shared/components/form/evidence-uploader.component';
import { Input } from '../../../shared/components/ui/input';
import { Textarea } from '../../../shared/components/ui/textarea';
import { Checkbox } from '../../../shared/components/ui/checkbox';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '../../../shared/components/ui/select';
import { Alert, AlertDescription } from '../../../shared/components/ui/alert';
import { EntitySheet } from '../../../shared/components/overlay/entity-sheet.component';
import { ConfirmDialog } from '../../../shared/components/overlay/confirm-dialog.component';
import { EntryFormFooter } from '../../../shared/components/lkps/entry-form-footer.component';
import { ReturnNoteAlert } from '../../../shared/components/lkps/return-note-alert.component';
import { ValidationSummary } from '../../../shared/components/lkps/validation-summary.component';

/** `z.input`, not `z.infer`: every nullable field carries `.default()`. */
type PrasaranaFormValues = z.input<typeof prasaranaSchema>;

const NONE_VALUE = '__none__';
const KEPEMILIKAN_OPTIONS = [
  { value: 'M', label: 'Milik sendiri' },
  { value: 'W', label: 'Sewa' },
] as const;
const LISENSI_OPTIONS = [
  { value: 'L', label: 'Berlisensi' },
  { value: 'P', label: 'Public Domain' },
  { value: 'T', label: 'Tidak Berlisensi' },
] as const;

const USAGE_FIELDS = [
  { key: 'usePenelitian', label: 'Penelitian' },
  { key: 'usePkm', label: 'PkM' },
  { key: 'usePendidikan', label: 'Pendidikan' },
] as const;

export type PrasaranaFormProps = {
  open: boolean;
  /** `null` while adding a new row. */
  record: PrasaranaDetail | null;
  /** The usage ticked by default for a brand-new row, from whichever page "+ Tambah" was clicked on. */
  defaultUsage: PrasaranaUsage;
  initialBukti: FileRef[];
  isKaprodi: boolean;
  readOnly: boolean;
  returnedBy: string | null;
  returnedAt: Date | null;
  onClose: () => void;
  onSaved: () => void;
  onHistory?: () => void;
};

/**
 * The one shared form for Prasarana (PRD §8.21), used identically by Tabel 3.A.1, 4.A.1 and 5.2 —
 * editing an existing row from any of the three opens the same record; adding one pre-ticks the
 * page's own usage, per `defaultUsage`.
 */
export function PrasaranaForm({ open, record, defaultUsage, initialBukti, isKaprodi, readOnly, returnedBy, returnedAt, onClose, onSaved, onHistory }: PrasaranaFormProps) {
  const summaryRef = useRef<HTMLDivElement>(null);
  const isCreate = !record;
  const [bukti, setBukti] = useState<FileRef[]>(initialBukti);

  const form = useForm<PrasaranaFormValues>({
    // `raw: true` keeps the resolver's transformed type equal to the form's own input type, which
    // is what `useActionForm` expects, and sends the raw strings to the action — the server schema
    // is what turns a blank input into `null`.
    resolver: zodResolver(prasaranaSchema, undefined, { raw: true }),
    defaultValues: {
      id: record?.id,
      rowVersion: record?.rowVersion,
      intent: 'draft',
      warningNotes: {},
      buktiFileIds: initialBukti.map((file) => file.id),
      nama: record?.nama ?? '',
      dayaTampung: record?.dayaTampung ?? '',
      luasM2: record?.luasM2 ?? '',
      kepemilikan: record?.kepemilikan ?? '',
      lisensi: record?.lisensi ?? '',
      perangkat: record?.perangkat ?? '',
      usePenelitian: record?.usePenelitian ?? defaultUsage === 'penelitian',
      usePkm: record?.usePkm ?? defaultUsage === 'pkm',
      usePendidikan: record?.usePendidikan ?? defaultUsage === 'pendidikan',
    },
  });

  const { submitWithIntent, isSubmitting, pendingIntent, violations, errorMessage, warningNotes, setWarningNote, highlightMissingNotes } = useActionForm({
    form,
    action: isCreate ? createPrasaranaAction : updatePrasaranaAction,
    successMessageFor: (intent) => (intent === 'draft' ? 'Tersimpan sebagai draf.' : isKaprodi ? 'Tersimpan dan terverifikasi.' : 'Diajukan ke Kaprodi.'),
    onSuccess: onSaved,
  });

  const guard = useUnsavedChangesGuard({ isDirty: form.formState.isDirty, onDiscard: onClose });

  function save(intent: 'draft' | 'submit') {
    form.setValue('buktiFileIds', bukti.map((file) => file.id));
    form.setValue('intent', intent);
    void submitWithIntent(intent).then(() => summaryRef.current?.focus());
  }

  const errors = form.formState.errors;
  // `useWatch` rather than `form.watch()`: the React Compiler cannot memoize a component that
  // calls the function `useForm()` hands back (react-hooks/incompatible-library).
  const kepemilikan = useWatch({ control: form.control, name: 'kepemilikan' });
  const lisensi = useWatch({ control: form.control, name: 'lisensi' });
  const usageValues = useWatch({ control: form.control, name: ['usePenelitian', 'usePkm', 'usePendidikan'] });
  const dayaTampung = useWatch({ control: form.control, name: 'dayaTampung' });
  const luasM2 = useWatch({ control: form.control, name: 'luasM2' });
  const buktiInvalid = violations.some((violation) => violation.field === 'bukti');
  const usageError = (errors.usePenelitian as { message?: string } | undefined)?.message;

  return (
    <>
      <EntitySheet
        open={open}
        onOpenChange={(next) => !next && onClose()}
        onBeforeClose={guard.requestClose}
        title="Prasarana"
        status={record?.status}
        footer={
          <EntryFormFooter
            status={record?.status}
            isKaprodi={isKaprodi}
            readOnly={readOnly}
            isSavingDraft={isSubmitting && pendingIntent === 'draft'}
            isSubmitting={isSubmitting && pendingIntent === 'submit'}
            onCancel={() => {
              if (guard.requestClose()) onClose();
            }}
            onSaveDraft={() => save('draft')}
            onSubmit={() => save('submit')}
            onHistory={onHistory}
          />
        }
      >
        <div className="flex flex-col gap-4">
          {record?.returnNote && returnedBy && returnedAt ? <ReturnNoteAlert returnedBy={returnedBy} returnedAt={returnedAt} note={record.returnNote} /> : null}
          {errorMessage ? (
            <Alert variant="danger">
              <AlertDescription>{errorMessage}</AlertDescription>
            </Alert>
          ) : null}

          <p className="text-[13px] leading-[19px] text-muted-foreground">* wajib diisi untuk diajukan</p>

          <fieldset disabled={readOnly} className="flex flex-col gap-4">
            <FormField id="nama" label="Nama Prasarana" required error={errors.nama?.message} help="Diisi nama laboratorium.">
              <Input id="nama" {...form.register('nama')} />
            </FormField>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <FormField id="dayaTampung" label="Daya Tampung" required error={errors.dayaTampung?.message}>
                <NumberInput value={typeof dayaTampung === 'number' ? dayaTampung : undefined} onChange={(next) => form.setValue('dayaTampung', next ?? '', { shouldValidate: true, shouldDirty: true })} />
              </FormField>
              <FormField id="luasM2" label="Luas Ruang (m²)" required error={errors.luasM2?.message}>
                <NumberInput value={typeof luasM2 === 'number' ? luasM2 : undefined} onChange={(next) => form.setValue('luasM2', next ?? '', { shouldValidate: true, shouldDirty: true })} />
              </FormField>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <FormField id="kepemilikan" label="Kepemilikan" required error={errors.kepemilikan?.message}>
                <Select value={kepemilikan || NONE_VALUE} onValueChange={(value) => form.setValue('kepemilikan', value === NONE_VALUE ? '' : (value as 'M' | 'W'), { shouldValidate: true, shouldDirty: true })} disabled={readOnly}>
                  <SelectTrigger id="kepemilikan" className="w-full">
                    <SelectValue placeholder="Pilih…" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value={NONE_VALUE}>—</SelectItem>
                    {KEPEMILIKAN_OPTIONS.map((option) => (
                      <SelectItem key={option.value} value={option.value}>
                        {option.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </FormField>
              <FormField id="lisensi" label="Lisensi" required error={errors.lisensi?.message}>
                <Select value={lisensi || NONE_VALUE} onValueChange={(value) => form.setValue('lisensi', value === NONE_VALUE ? '' : (value as 'L' | 'P' | 'T'), { shouldValidate: true, shouldDirty: true })} disabled={readOnly}>
                  <SelectTrigger id="lisensi" className="w-full">
                    <SelectValue placeholder="Pilih…" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value={NONE_VALUE}>—</SelectItem>
                    {LISENSI_OPTIONS.map((option) => (
                      <SelectItem key={option.value} value={option.value}>
                        {option.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </FormField>
            </div>

            <FormField id="perangkat" label="Perangkat" required error={errors.perangkat?.message} help="Hardware, software, bandwidth, devices, tools.">
              <Textarea id="perangkat" {...form.register('perangkat')} />
            </FormField>

            <div className="flex flex-col gap-1.5">
              <span className="text-[13px] font-semibold text-foreground">
                Digunakan untuk<span className="text-destructive"> *</span>
              </span>
              <div className="flex flex-wrap gap-4">
                {USAGE_FIELDS.map((field, index) => (
                  <label key={field.key} className="flex items-center gap-2 text-sm">
                    <Checkbox
                      checked={usageValues[index] ?? false}
                      disabled={readOnly}
                      onCheckedChange={(checked) => form.setValue(field.key, checked === true, { shouldValidate: true, shouldDirty: true })}
                    />
                    {field.label}
                  </label>
                ))}
              </div>
              {usageError ? <p className="text-[13px] leading-[19px] text-destructive">{usageError}</p> : null}
            </div>

            <EvidenceUploader value={bukti} onChange={setBukti} required invalid={buktiInvalid} readOnly={readOnly} />
          </fieldset>

          <ValidationSummary
            ref={summaryRef}
            violations={violations}
            warningNotes={warningNotes}
            onWarningNoteChange={setWarningNote}
            highlightMissingNotes={highlightMissingNotes}
            onFocusField={(field) => document.getElementById(field)?.focus()}
          />
        </div>
      </EntitySheet>

      <ConfirmDialog
        open={guard.isPrompting}
        onOpenChange={(next) => !next && guard.keepEditing()}
        title="Buang perubahan yang belum disimpan?"
        description="Perubahan pada formulir ini akan hilang."
        confirmLabel="Buang"
        destructive
        onConfirm={guard.discard}
      />
    </>
  );
}
