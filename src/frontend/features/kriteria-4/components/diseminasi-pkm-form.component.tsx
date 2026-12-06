'use client';

import { useRef, useState } from 'react';
import type { z } from 'zod';
import { useForm, useWatch } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { lingkupOptions } from '@shared/constants/lingkup-options';
import { diseminasiPkmSchema } from '@shared/schemas/kriteria-4/diseminasi-pkm.schema';
import type { FileRef } from '@shared/types/file-ref.type';
import type { ResolvedYear } from '@shared/types/period.type';
import { createDiseminasiPkmAction } from '@backend/features/kriteria-4/actions/create-diseminasi-pkm.action';
import { updateDiseminasiPkmAction } from '@backend/features/kriteria-4/actions/update-diseminasi-pkm.action';
import { searchPkmOptionsQuery } from '@backend/features/tridharma/queries/search-pkm-options.query';
import type { DiseminasiPkmDetail } from '@backend/features/kriteria-4/queries/get-diseminasi-pkm.query';
import { useActionForm } from '../../../shared/hooks/use-action-form';
import { useUnsavedChangesGuard } from '../../../shared/hooks/use-unsaved-changes-guard';
import { FormField } from '../../../shared/components/form/form-field.component';
import { OptionPicker } from '../../../shared/components/form/option-picker.component';
import type { PickerOption } from '../../../shared/components/form/option-picker.component';
import { YearSelect } from '../../../shared/components/form/year-select.component';
import { EvidenceUploader } from '../../../shared/components/form/evidence-uploader.component';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '../../../shared/components/ui/select';
import { Input } from '../../../shared/components/ui/input';
import { Alert, AlertDescription } from '../../../shared/components/ui/alert';
import { EntitySheet } from '../../../shared/components/overlay/entity-sheet.component';
import { ConfirmDialog } from '../../../shared/components/overlay/confirm-dialog.component';
import { EntryFormFooter } from '../../../shared/components/lkps/entry-form-footer.component';
import { ReturnNoteAlert } from '../../../shared/components/lkps/return-note-alert.component';
import { ValidationSummary } from '../../../shared/components/lkps/validation-summary.component';
import { DerivedField } from '../../../shared/components/lkps/derived-field.component';

const NONE_VALUE = '__none__';

/** `z.input`, not `z.infer`: `lingkup`/`bentuk` carry `.default()`. */
type DiseminasiPkmFormValues = z.input<typeof diseminasiPkmSchema>;

export type DiseminasiPkmFormProps = {
  open: boolean;
  /** `null` while adding a new row. */
  record: DiseminasiPkmDetail | null;
  /** The active period's TS-2..TS years, for the Tahun Akademik picker. */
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

/**
 * The sheet for one Tabel 4.C.2 entry (PRD §8.30) — the one Kriteria 4 form not built on
 * `TridharmaFormFields`: the owner is never user-facing here, for any role, so there is no
 * `PersonPicker`/`canPickDosen`/`fixedDosen` anywhere. Picking a PkM fills both `DerivedField`s
 * from the picked option's own `judul`/`ketuaNama` (`searchPkmOptionsQuery`'s extended return
 * shape) immediately, and from the saved row's own join on reopen.
 */
export function DiseminasiPkmForm({ open, record, years, initialBukti, isKaprodi, readOnly, returnedBy, returnedAt, onClose, onSaved, onHistory }: DiseminasiPkmFormProps) {
  const summaryRef = useRef<HTMLDivElement>(null);
  const isCreate = !record;
  const [bukti, setBukti] = useState<FileRef[]>(initialBukti);
  const [pkmOption, setPkmOption] = useState<(PickerOption & { ketuaNama?: string }) | null>(record ? { id: record.tridharmaId, label: record.pkmJudul ?? '—', ketuaNama: record.dosenNama } : null);

  const form = useForm<DiseminasiPkmFormValues>({
    // `raw: true` keeps the resolver's transformed type equal to the form's own input type, which
    // is what `useActionForm` expects, and sends the raw strings to the action — the server schema
    // is what turns a blank input into `null`.
    resolver: zodResolver(diseminasiPkmSchema, undefined, { raw: true }),
    defaultValues: {
      id: record?.id,
      rowVersion: record?.rowVersion,
      intent: 'draft',
      warningNotes: {},
      buktiFileIds: initialBukti.map((file) => file.id),
      tridharmaId: record?.tridharmaId ?? '',
      lingkup: record?.lingkup ?? null,
      academicYearId: record?.academicYearId ?? '',
      bentuk: record?.bentuk ?? '',
    },
  });

  const { submitWithIntent, isSubmitting, pendingIntent, violations, errorMessage, warningNotes, setWarningNote, highlightMissingNotes } = useActionForm({
    form,
    action: isCreate ? createDiseminasiPkmAction : updateDiseminasiPkmAction,
    successMessageFor: (intent) => (intent === 'draft' ? 'Tersimpan sebagai draf.' : isKaprodi ? 'Tersimpan dan terverifikasi.' : 'Diajukan ke Kaprodi.'),
    onSuccess: onSaved,
  });

  const guard = useUnsavedChangesGuard({ isDirty: form.formState.isDirty, onDiscard: onClose });

  function save(intent: 'draft' | 'submit') {
    form.setValue('buktiFileIds', bukti.map((file) => file.id));
    form.setValue('intent', intent);
    void submitWithIntent(intent).then(() => summaryRef.current?.focus());
  }

  function handlePkmChange(value: PickerOption | null) {
    setPkmOption(value as (PickerOption & { ketuaNama?: string }) | null);
    form.setValue('tridharmaId', value?.id ?? '', { shouldDirty: true, shouldValidate: true });
  }

  const errors = form.formState.errors;
  // `useWatch` rather than `form.watch()`: the React Compiler cannot memoize a component that
  // calls the function `useForm()` hands back (react-hooks/incompatible-library).
  const lingkup = useWatch({ control: form.control, name: 'lingkup' });
  const academicYearId = useWatch({ control: form.control, name: 'academicYearId' });
  const buktiInvalid = violations.some((violation) => violation.field === 'bukti');

  return (
    <>
      <EntitySheet
        open={open}
        onOpenChange={(next) => !next && onClose()}
        onBeforeClose={guard.requestClose}
        title={isCreate ? 'Tambah Diseminasi' : 'Diseminasi Hasil PkM'}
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
            <FormField id="tridharmaId" label="PkM" required error={errors.tridharmaId?.message}>
              <OptionPicker value={pkmOption} onChange={handlePkmChange} onSearch={searchPkmOptionsQuery} placeholder="Cari judul PkM…" disabled={readOnly} />
            </FormField>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <DerivedField label="Nama DTPR (Ketua)" value={pkmOption?.ketuaNama ?? '—'} source="PkM yang dipilih" />
              <DerivedField label="Judul" value={pkmOption?.label ?? '—'} source="PkM yang dipilih" />
            </div>

            <FormField id="lingkup" label="Diseminasi Hasil PkM" required error={errors.lingkup?.message}>
              <Select value={lingkup || NONE_VALUE} onValueChange={(value) => form.setValue('lingkup', value as 'L' | 'N' | 'I', { shouldValidate: true, shouldDirty: true })} disabled={readOnly}>
                <SelectTrigger id="lingkup" className="w-full">
                  <SelectValue placeholder="Pilih…" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={NONE_VALUE} disabled>
                    Pilih…
                  </SelectItem>
                  {lingkupOptions.map((option) => (
                    <SelectItem key={option.value} value={option.value}>
                      {option.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </FormField>

            <FormField id="academicYearId" label="Tahun Akademik" required error={errors.academicYearId?.message}>
              <YearSelect id="academicYearId" years={years} value={academicYearId || undefined} onChange={(value) => form.setValue('academicYearId', value, { shouldValidate: true, shouldDirty: true })} disabled={readOnly} />
            </FormField>

            <FormField id="bentuk" label="Bentuk Diseminasi" error={errors.bentuk?.message} help='Internal, misalnya "Seminar nasional".'>
              <Input id="bentuk" {...form.register('bentuk')} disabled={readOnly} />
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
