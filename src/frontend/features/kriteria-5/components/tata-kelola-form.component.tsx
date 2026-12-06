'use client';

import { useRef, useState } from 'react';
import type { z } from 'zod';
import { useForm, useWatch } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { tataKelolaSchema } from '@shared/schemas/kriteria-5/tata-kelola.schema';
import { aksesSistemOptions } from '@shared/constants/akses-sistem-options';
import type { FileRef } from '@shared/types/file-ref.type';
import { createTataKelolaAction } from '@backend/features/kriteria-5/actions/create-tata-kelola.action';
import { updateTataKelolaAction } from '@backend/features/kriteria-5/actions/update-tata-kelola.action';
import type { TataKelolaDetail } from '@backend/features/kriteria-5/queries/get-tata-kelola.query';
import type { RefOptionPickerItem } from '@backend/features/master/queries/list-ref-options-for-form.query';
import { useActionForm } from '../../../shared/hooks/use-action-form';
import { useUnsavedChangesGuard } from '../../../shared/hooks/use-unsaved-changes-guard';
import { FormField } from '../../../shared/components/form/form-field.component';
import { RefSelect } from '../../../shared/components/form/ref-select.component';
import { Input } from '../../../shared/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '../../../shared/components/ui/select';
import { EvidenceUploader } from '../../../shared/components/form/evidence-uploader.component';
import { Alert, AlertDescription } from '../../../shared/components/ui/alert';
import { EntitySheet } from '../../../shared/components/overlay/entity-sheet.component';
import { ConfirmDialog } from '../../../shared/components/overlay/confirm-dialog.component';
import { EntryFormFooter } from '../../../shared/components/lkps/entry-form-footer.component';
import { ReturnNoteAlert } from '../../../shared/components/lkps/return-note-alert.component';
import { ValidationSummary } from '../../../shared/components/lkps/validation-summary.component';

const NONE_VALUE = '__none__';

/** `z.input`, not `z.infer`: the nullable fields carry `.default()`. */
type TataKelolaFormValues = z.input<typeof tataKelolaSchema>;

export type TataKelolaFormProps = {
  open: boolean;
  /** `null` while adding a new row. */
  record: TataKelolaDetail | null;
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

/**
 * The sheet for one Tabel 5.1 entry (PRD §8.32) — the ref-or-custom "Jenis Tata Kelola" field
 * uses `RefSelect`'s own `allowCustom` pair, the same shape as `FleksibilitasPembelajaranForm`'s
 * "Bentuk Pembelajaran". Unlike every other ref-or-custom entity in this codebase, several rows
 * may share the same Jenis (no V-22) — nothing here enforces otherwise.
 */
export function TataKelolaForm({ open, record, jenisOptions, initialBukti, isKaprodi, readOnly, returnedBy, returnedAt, onClose, onSaved, onHistory }: TataKelolaFormProps) {
  const summaryRef = useRef<HTMLDivElement>(null);
  const isCreate = !record;
  const [bukti, setBukti] = useState<FileRef[]>(initialBukti);

  const form = useForm<TataKelolaFormValues>({
    // `raw: true` keeps the resolver's transformed type equal to the form's own input type, which
    // is what `useActionForm` expects, and sends the raw strings to the action — the server schema
    // is what turns a blank input into `null`.
    resolver: zodResolver(tataKelolaSchema, undefined, { raw: true }),
    defaultValues: {
      id: record?.id,
      rowVersion: record?.rowVersion,
      intent: 'draft',
      warningNotes: {},
      buktiFileIds: initialBukti.map((file) => file.id),
      jenisId: record?.jenisId ?? '',
      jenisCustom: record?.jenisCustom ?? '',
      namaSistem: record?.namaSistem ?? '',
      akses: record?.akses ?? '',
      unitPengelola: record?.unitPengelola ?? '',
    },
  });

  const { submitWithIntent, isSubmitting, pendingIntent, violations, errorMessage, warningNotes, setWarningNote, highlightMissingNotes } = useActionForm({
    form,
    action: isCreate ? createTataKelolaAction : updateTataKelolaAction,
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
  const jenisCustom = useWatch({ control: form.control, name: 'jenisCustom' });
  const namaSistem = useWatch({ control: form.control, name: 'namaSistem' });
  const akses = useWatch({ control: form.control, name: 'akses' });
  const unitPengelola = useWatch({ control: form.control, name: 'unitPengelola' });
  const buktiInvalid = violations.some((violation) => violation.field === 'bukti');

  return (
    <>
      <EntitySheet
        open={open}
        onOpenChange={(next) => !next && onClose()}
        onBeforeClose={guard.requestClose}
        title={isCreate ? 'Tambah Sistem Tata Kelola' : 'Sistem Tata Kelola'}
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
            <FormField id="jenisId" label="Jenis Tata Kelola" required error={errors.jenisId?.message ?? errors.jenisCustom?.message}>
              <RefSelect
                allowEmpty={false}
                value={jenisId || null}
                onChange={(value) => form.setValue('jenisId', value ?? '', { shouldValidate: true, shouldDirty: true })}
                options={jenisOptions.map((option) => ({ id: option.id, label: option.label }))}
                allowCustom
                customValue={jenisCustom}
                onCustomChange={(value) => form.setValue('jenisCustom', value, { shouldValidate: true, shouldDirty: true })}
                disabled={readOnly}
              />
            </FormField>

            <FormField id="namaSistem" label="Nama Sistem Informasi" required error={errors.namaSistem?.message}>
              <Input id="namaSistem" value={namaSistem ?? ''} onChange={(event) => form.setValue('namaSistem', event.target.value, { shouldValidate: true, shouldDirty: true })} disabled={readOnly} />
            </FormField>

            <FormField id="akses" label="Akses" required error={errors.akses?.message}>
              <Select value={akses || NONE_VALUE} onValueChange={(value) => form.setValue('akses', value as 'lokal' | 'internet', { shouldValidate: true, shouldDirty: true })} disabled={readOnly}>
                <SelectTrigger id="akses" className="w-full">
                  <SelectValue placeholder="Pilih…" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={NONE_VALUE} disabled>
                    Pilih…
                  </SelectItem>
                  {aksesSistemOptions.map((option) => (
                    <SelectItem key={option.value} value={option.value}>
                      {option.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </FormField>

            <FormField id="unitPengelola" label="Unit Kerja/SDM Pengelola" required error={errors.unitPengelola?.message}>
              <Input
                id="unitPengelola"
                value={unitPengelola ?? ''}
                onChange={(event) => form.setValue('unitPengelola', event.target.value, { shouldValidate: true, shouldDirty: true })}
                disabled={readOnly}
              />
            </FormField>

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
