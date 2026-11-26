'use client';

import { useRef, useState } from 'react';
import type { z } from 'zod';
import { useForm, useWatch } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { kualifikasiTendikSchema } from '@shared/schemas/kriteria-1/kualifikasi-tendik.schema';
import type { FileRef } from '@shared/types/file-ref.type';
import { createKualifikasiTendikAction } from '@backend/features/kriteria-1/actions/create-kualifikasi-tendik.action';
import { updateKualifikasiTendikAction } from '@backend/features/kriteria-1/actions/update-kualifikasi-tendik.action';
import type { KualifikasiTendikDetail } from '@backend/features/kriteria-1/queries/get-kualifikasi-tendik.query';
import type { RefOptionPickerItem } from '@backend/features/master/queries/list-ref-options-for-form.query';
import { useActionForm } from '../../../shared/hooks/use-action-form';
import { useUnsavedChangesGuard } from '../../../shared/hooks/use-unsaved-changes-guard';
import { FormField } from '../../../shared/components/form/form-field.component';
import { NumberInput } from '../../../shared/components/form/number-input.component';
import { RefSelect } from '../../../shared/components/form/ref-select.component';
import { EvidenceUploader } from '../../../shared/components/form/evidence-uploader.component';
import { Input } from '../../../shared/components/ui/input';
import { Alert, AlertDescription } from '../../../shared/components/ui/alert';
import { EntitySheet } from '../../../shared/components/overlay/entity-sheet.component';
import { ConfirmDialog } from '../../../shared/components/overlay/confirm-dialog.component';
import { EntryFormFooter } from '../../../shared/components/lkps/entry-form-footer.component';
import { ReturnNoteAlert } from '../../../shared/components/lkps/return-note-alert.component';
import { ValidationSummary } from '../../../shared/components/lkps/validation-summary.component';

/** `z.input`, not `z.infer`: the nullable count and text fields carry `.default()`. */
type KualifikasiTendikFormValues = z.input<typeof kualifikasiTendikSchema>;

/** The eight education columns PRD §8.9 groups under "Jumlah Tenaga Kependidikan dengan Pendidikan Terakhir". */
const EDUCATION_FIELDS = [
  { key: 'nS3', label: 'S3' },
  { key: 'nS2', label: 'S2' },
  { key: 'nS1', label: 'S1' },
  { key: 'nD4', label: 'D4' },
  { key: 'nD3', label: 'D3' },
  { key: 'nD2', label: 'D2' },
  { key: 'nD1', label: 'D1' },
  { key: 'nSma', label: 'SMA/SMK/MA' },
] as const;

export type KualifikasiTendikFormProps = {
  open: boolean;
  /** `null` while adding a new row. */
  record: KualifikasiTendikDetail | null;
  jenisOptions: RefOptionPickerItem[];
  initialBukti: FileRef[];
  isKaprodi: boolean;
  readOnly: boolean;
  returnedBy: string | null;
  returnedAt: Date | null;
  onClose: () => void;
  onSaved: () => void;
  onHistory?: () => void;
};

export function KualifikasiTendikForm({
  open,
  record,
  jenisOptions,
  initialBukti,
  isKaprodi,
  readOnly,
  returnedBy,
  returnedAt,
  onClose,
  onSaved,
  onHistory,
}: KualifikasiTendikFormProps) {
  const summaryRef = useRef<HTMLDivElement>(null);
  const isCreate = !record;
  const [bukti, setBukti] = useState<FileRef[]>(initialBukti);

  const form = useForm<KualifikasiTendikFormValues>({
    // `raw: true` keeps the resolver's transformed type equal to the form's own input type, which
    // is what `useActionForm` expects, and sends the raw strings to the action — the server schema
    // is what turns a blank input into `null`.
    resolver: zodResolver(kualifikasiTendikSchema, undefined, { raw: true }),
    defaultValues: {
      id: record?.id,
      rowVersion: record?.rowVersion,
      intent: 'draft',
      warningNotes: {},
      buktiFileIds: initialBukti.map((file) => file.id),
      jenisId: record?.jenisId ?? '',
      nS3: record?.nS3 ?? '',
      nS2: record?.nS2 ?? '',
      nS1: record?.nS1 ?? '',
      nD4: record?.nD4 ?? '',
      nD3: record?.nD3 ?? '',
      nD2: record?.nD2 ?? '',
      nD1: record?.nD1 ?? '',
      nSma: record?.nSma ?? '',
      unitKerja: record?.unitKerja ?? '',
    },
  });

  const { submitWithIntent, isSubmitting, pendingIntent, violations, errorMessage, warningNotes, setWarningNote, highlightMissingNotes } = useActionForm({
    form,
    action: isCreate ? createKualifikasiTendikAction : updateKualifikasiTendikAction,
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
  const jenisId = useWatch({ control: form.control, name: 'jenisId' });
  const counts = useWatch({ control: form.control, name: EDUCATION_FIELDS.map((field) => field.key) });

  return (
    <>
      <EntitySheet
        open={open}
        onOpenChange={(next) => !next && onClose()}
        onBeforeClose={guard.requestClose}
        title={isCreate ? 'Tambah Tenaga Kependidikan' : 'Kualifikasi Tenaga Kependidikan'}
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
            <FormField id="jenisId" label="Jenis Tenaga Kependidikan" required error={errors.jenisId?.message}>
              <RefSelect
                allowEmpty={false}
                value={jenisId}
                onChange={(value) => form.setValue('jenisId', value ?? '', { shouldValidate: true, shouldDirty: true })}
                options={jenisOptions.map((option) => ({ id: option.id, label: option.label }))}
              />
            </FormField>

            <div className="flex flex-col gap-1.5">
              <span className="text-[13px] font-semibold text-foreground">
                Jumlah Tenaga Kependidikan dengan Pendidikan Terakhir<span className="text-destructive"> *</span>
              </span>
              <div className="grid grid-cols-4 gap-3 sm:grid-cols-8">
                {EDUCATION_FIELDS.map((field, index) => (
                  <FormField key={field.key} id={field.key} label={field.label} error={errors[field.key]?.message}>
                    <NumberInput
                      value={typeof counts[index] === 'number' ? counts[index] : undefined}
                      onChange={(value) => form.setValue(field.key, value ?? '', { shouldValidate: true, shouldDirty: true })}
                    />
                  </FormField>
                ))}
              </div>
            </div>

            <FormField id="unitKerja" label="Unit Kerja" required error={errors.unitKerja?.message}>
              <Input {...form.register('unitKerja')} />
            </FormField>

            <EvidenceUploader value={bukti} onChange={setBukti} required={false} label="Lampiran internal" readOnly={readOnly} />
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
