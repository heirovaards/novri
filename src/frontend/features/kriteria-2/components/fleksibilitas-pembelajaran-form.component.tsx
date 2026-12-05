'use client';

import { useRef, useState } from 'react';
import type { z } from 'zod';
import { useForm, useWatch } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { fleksibilitasPembelajaranSchema } from '@shared/schemas/kriteria-2/fleksibilitas-pembelajaran.schema';
import type { FileRef } from '@shared/types/file-ref.type';
import type { ResolvedYear } from '@shared/types/period.type';
import { createFleksibilitasPembelajaranAction } from '@backend/features/kriteria-2/actions/create-fleksibilitas-pembelajaran.action';
import { updateFleksibilitasPembelajaranAction } from '@backend/features/kriteria-2/actions/update-fleksibilitas-pembelajaran.action';
import type { FleksibilitasPembelajaranDetail } from '@backend/features/kriteria-2/queries/get-fleksibilitas-pembelajaran.query';
import type { RefOptionPickerItem } from '@backend/features/master/queries/list-ref-options-for-form.query';
import { useActionForm } from '../../../shared/hooks/use-action-form';
import { useUnsavedChangesGuard } from '../../../shared/hooks/use-unsaved-changes-guard';
import { FormField } from '../../../shared/components/form/form-field.component';
import { RefSelect } from '../../../shared/components/form/ref-select.component';
import { YearAmountGrid } from '../../../shared/components/form/year-amount-grid.component';
import { EvidenceUploader } from '../../../shared/components/form/evidence-uploader.component';
import { Alert, AlertDescription } from '../../../shared/components/ui/alert';
import { EntitySheet } from '../../../shared/components/overlay/entity-sheet.component';
import { ConfirmDialog } from '../../../shared/components/overlay/confirm-dialog.component';
import { EntryFormFooter } from '../../../shared/components/lkps/entry-form-footer.component';
import { ReturnNoteAlert } from '../../../shared/components/lkps/return-note-alert.component';
import { ValidationSummary } from '../../../shared/components/lkps/validation-summary.component';

/** `z.input`, not `z.infer`: the nullable fields carry `.default()`. */
type FleksibilitasPembelajaranFormValues = z.input<typeof fleksibilitasPembelajaranSchema>;

export type FleksibilitasPembelajaranFormProps = {
  open: boolean;
  /** `null` while adding a new row. */
  record: FleksibilitasPembelajaranDetail | null;
  bentukPembelajaranOptions: RefOptionPickerItem[];
  years: ResolvedYear[];
  initialBukti: FileRef[];
  isKaprodi: boolean;
  readOnly: boolean;
  returnedBy: string | null;
  returnedAt: Date | null;
  onClose: () => void;
  onSaved: () => void;
  onHistory?: () => void;
};

export function FleksibilitasPembelajaranForm({
  open,
  record,
  bentukPembelajaranOptions,
  years,
  initialBukti,
  isKaprodi,
  readOnly,
  returnedBy,
  returnedAt,
  onClose,
  onSaved,
  onHistory,
}: FleksibilitasPembelajaranFormProps) {
  const summaryRef = useRef<HTMLDivElement>(null);
  const isCreate = !record;
  const [bukti, setBukti] = useState<FileRef[]>(initialBukti);

  const form = useForm<FleksibilitasPembelajaranFormValues>({
    // `raw: true` keeps the resolver's transformed type equal to the form's own input type, which
    // is what `useActionForm` expects, and sends the raw strings to the action — the server schema
    // is what turns a blank input into `null`.
    resolver: zodResolver(fleksibilitasPembelajaranSchema, undefined, { raw: true }),
    defaultValues: {
      id: record?.id,
      rowVersion: record?.rowVersion,
      intent: 'draft',
      warningNotes: {},
      buktiFileIds: initialBukti.map((file) => file.id),
      bentukId: record?.bentukId ?? '',
      labelCustom: record?.labelCustom ?? '',
      years: record?.years ?? {},
    },
  });

  const { submitWithIntent, isSubmitting, pendingIntent, violations, errorMessage, warningNotes, setWarningNote, highlightMissingNotes } = useActionForm({
    form,
    action: isCreate ? createFleksibilitasPembelajaranAction : updateFleksibilitasPembelajaranAction,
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
  const bentukId = useWatch({ control: form.control, name: 'bentukId' });
  const labelCustom = useWatch({ control: form.control, name: 'labelCustom' });
  const yearsValue = useWatch({ control: form.control, name: 'years' }) ?? {};
  const buktiInvalid = violations.some((violation) => violation.field === 'bukti');
  // RHF's generated error type for a `z.record(...)` field resolves `message` through the
  // record's own index signature rather than `FieldError`, so it has to be read back as one.
  const yearsError = (errors.years as { message?: string } | undefined)?.message;

  return (
    <>
      <EntitySheet
        open={open}
        onOpenChange={(next) => !next && onClose()}
        onBeforeClose={guard.requestClose}
        title="Fleksibilitas Pembelajaran"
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
            <FormField id="bentukId" label="Bentuk Pembelajaran" required error={errors.bentukId?.message ?? errors.labelCustom?.message}>
              <RefSelect
                allowEmpty={false}
                value={bentukId}
                onChange={(value) => form.setValue('bentukId', value ?? '', { shouldValidate: true, shouldDirty: true })}
                options={bentukPembelajaranOptions.map((option) => ({ id: option.id, label: option.label }))}
                allowCustom
                customValue={labelCustom}
                onCustomChange={(value) => form.setValue('labelCustom', value, { shouldValidate: true, shouldDirty: true })}
                disabled={readOnly}
              />
            </FormField>

            <div className="flex flex-col gap-1.5">
              <span className="text-[13px] font-semibold text-foreground">
                Jumlah Mahasiswa TS-2 / TS-1 / TS<span className="text-destructive"> *</span>
              </span>
              <YearAmountGrid
                idPrefix="years"
                years={years}
                values={yearsValue}
                onChange={(academicYearId, value) => form.setValue('years', { ...yearsValue, [academicYearId]: value }, { shouldValidate: true, shouldDirty: true })}
                mode="int"
                disabled={readOnly}
              />
              {yearsError ? <p className="text-[13px] leading-[19px] text-destructive">{yearsError}</p> : null}
            </div>

            <EvidenceUploader value={bukti} onChange={setBukti} required readOnly={readOnly} invalid={buktiInvalid} />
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
