'use client';

import { useRef } from 'react';
import type { z } from 'zod';
import { useForm, useWatch } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { programStudiUppsSchema } from '@shared/schemas/identitas/program-studi-upps.schema';
import { jenisProgramValues } from '@shared/constants/jenis-program-values';
import { createProgramStudiUppsAction } from '@backend/features/identitas/actions/create-program-studi-upps.action';
import { updateProgramStudiUppsAction } from '@backend/features/identitas/actions/update-program-studi-upps.action';
import type { ProgramStudiUppsDetail } from '@backend/features/identitas/queries/get-program-studi-upps.query';
import type { RefOptionPickerItem } from '@backend/features/master/queries/list-ref-options-for-form.query';
import { useActionForm } from '../../../shared/hooks/use-action-form';
import { useUnsavedChangesGuard } from '../../../shared/hooks/use-unsaved-changes-guard';
import { FormField } from '../../../shared/components/form/form-field.component';
import { NumberInput } from '../../../shared/components/form/number-input.component';
import { RefSelect } from '../../../shared/components/form/ref-select.component';
import { Input } from '../../../shared/components/ui/input';
import { Checkbox } from '../../../shared/components/ui/checkbox';
import { Alert, AlertDescription } from '../../../shared/components/ui/alert';
import { EntitySheet } from '../../../shared/components/overlay/entity-sheet.component';
import { ConfirmDialog } from '../../../shared/components/overlay/confirm-dialog.component';
import { DerivedField } from '../../../shared/components/lkps/derived-field.component';
import { EntryFormFooter } from '../../../shared/components/lkps/entry-form-footer.component';
import { ReturnNoteAlert } from '../../../shared/components/lkps/return-note-alert.component';
import { ValidationSummary } from '../../../shared/components/lkps/validation-summary.component';

/** `z.input`, not `z.infer`: `isSelf` and the nullable fields carry `.default()`. */
type ProgramStudiUppsFormValues = z.input<typeof programStudiUppsSchema>;

export type ProgramStudiUppsFormProps = {
  open: boolean;
  /** `null` while adding a new row. */
  record: ProgramStudiUppsDetail | null;
  peringkatOptions: RefOptionPickerItem[];
  /** Another row already carries the flag, so this one may not take it (V-24). */
  selfTakenElsewhere: boolean;
  isKaprodi: boolean;
  readOnly: boolean;
  returnedBy: string | null;
  returnedAt: Date | null;
  onClose: () => void;
  onSaved: () => void;
  onHistory?: () => void;
};

export function ProgramStudiUppsForm({
  open,
  record,
  peringkatOptions,
  selfTakenElsewhere,
  isKaprodi,
  readOnly,
  returnedBy,
  returnedAt,
  onClose,
  onSaved,
  onHistory,
}: ProgramStudiUppsFormProps) {
  const summaryRef = useRef<HTMLDivElement>(null);
  const isCreate = !record;

  const form = useForm<ProgramStudiUppsFormValues>({
    // `raw: true` keeps the resolver's transformed type equal to the form's own input type, which
    // is what `useActionForm` expects, and sends the raw strings to the action — the server schema
    // is what turns a blank input into `null`.
    resolver: zodResolver(programStudiUppsSchema, undefined, { raw: true }),
    defaultValues: {
      id: record?.id,
      rowVersion: record?.rowVersion,
      intent: 'draft',
      warningNotes: {},
      jenisProgram: (record?.jenisProgram ?? '') as ProgramStudiUppsFormValues['jenisProgram'],
      namaPs: record?.namaPs ?? '',
      peringkatId: record?.peringkatId ?? '',
      skNomor: record?.skNomor ?? '',
      skTanggal: record?.skTanggal ?? '',
      tanggalKadaluarsa: record?.tanggalKadaluarsa ?? '',
      isSelf: record?.isSelf ?? false,
      jumlahMahasiswaTs: record?.jumlahMahasiswaTs ?? '',
    },
  });

  const { submitWithIntent, isSubmitting, pendingIntent, violations, errorMessage, warningNotes, setWarningNote, highlightMissingNotes } = useActionForm({
    form,
    action: isCreate ? createProgramStudiUppsAction : updateProgramStudiUppsAction,
    successMessageFor: (intent) => (intent === 'draft' ? 'Tersimpan sebagai draf.' : isKaprodi ? 'Tersimpan dan terverifikasi.' : 'Diajukan ke Kaprodi.'),
    onSuccess: onSaved,
  });

  const guard = useUnsavedChangesGuard({ isDirty: form.formState.isDirty, onDiscard: onClose });

  function save(intent: 'draft' | 'submit') {
    form.setValue('intent', intent);
    void submitWithIntent(intent).then(() => summaryRef.current?.focus());
  }

  const errors = form.formState.errors;
  // `useWatch` rather than `form.watch()`: the React Compiler cannot memoize a component that
  // calls the function `useForm()` hands back (react-hooks/incompatible-library).
  const jenisProgram = useWatch({ control: form.control, name: 'jenisProgram' });
  const peringkatId = useWatch({ control: form.control, name: 'peringkatId' });
  const isSelf = useWatch({ control: form.control, name: 'isSelf' }) === true;
  const jumlahMahasiswaTs = useWatch({ control: form.control, name: 'jumlahMahasiswaTs' });

  return (
    <>
      <EntitySheet
        open={open}
        onOpenChange={(next) => !next && onClose()}
        onBeforeClose={guard.requestClose}
        title={isCreate ? 'Tambah Program Studi' : 'Ubah Program Studi'}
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
          {record?.returnNote && !(returnedBy && returnedAt) ? (
            <Alert variant="danger">
              <AlertDescription>{record.returnNote}</AlertDescription>
            </Alert>
          ) : null}
          {errorMessage ? (
            <Alert variant="danger">
              <AlertDescription>{errorMessage}</AlertDescription>
            </Alert>
          ) : null}

          <p className="text-[13px] leading-[19px] text-muted-foreground">* wajib diisi untuk diajukan</p>

          <fieldset disabled={readOnly} className="flex flex-col gap-4">
            <FormField id="jenisProgram" label="Jenis Program" required error={errors.jenisProgram?.message}>
              <RefSelect
                allowEmpty={false}
                value={jenisProgram}
                onChange={(value) => form.setValue('jenisProgram', (value ?? '') as ProgramStudiUppsFormValues['jenisProgram'], { shouldValidate: true })}
                options={jenisProgramValues.map((value) => ({ id: value, label: value }))}
              />
            </FormField>
            <FormField id="namaPs" label="Nama Program Studi" required error={errors.namaPs?.message}>
              <Input {...form.register('namaPs')} />
            </FormField>
            <FormField id="peringkatId" label="Status/Peringkat" required error={errors.peringkatId?.message}>
              <RefSelect
                value={peringkatId}
                onChange={(value) => form.setValue('peringkatId', value ?? '', { shouldValidate: true })}
                options={peringkatOptions.map((option) => ({ id: option.id, label: option.label }))}
              />
            </FormField>
            <FormField id="skNomor" label="No. SK" required error={errors.skNomor?.message}>
              <Input {...form.register('skNomor')} />
            </FormField>
            <FormField id="skTanggal" label="Tgl. SK" required error={errors.skTanggal?.message}>
              <Input type="date" {...form.register('skTanggal')} />
            </FormField>
            <FormField
              id="tanggalKadaluarsa"
              label="Tgl. Kadaluarsa"
              required
              help="Harus setelah Tgl. SK."
              error={errors.tanggalKadaluarsa?.message}
            >
              <Input type="date" {...form.register('tanggalKadaluarsa')} />
            </FormField>

            <div className="flex flex-col gap-1.5">
              <label className="flex items-center gap-2 text-[13px] font-semibold text-foreground">
                <Checkbox
                  checked={isSelf}
                  disabled={readOnly || (selfTakenElsewhere && !isSelf)}
                  onCheckedChange={(checked) => form.setValue('isSelf', checked === true, { shouldValidate: true, shouldDirty: true })}
                />
                Program studi ini
              </label>
              <p className="text-[13px] leading-[19px] text-muted-foreground">
                {selfTakenElsewhere && !isSelf
                  ? 'Baris lain sudah ditandai sebagai program studi ini.'
                  : 'Hanya satu baris dalam satu periode yang dapat ditandai.'}
              </p>
            </div>

            {isSelf ? (
              // PRD §8.2 derives this from Tabel 2.A.1, whose helper arrives in Phase 09, so the
              // value is unavailable rather than typed. One place to change when it lands.
              <DerivedField label="Jumlah Mahasiswa saat TS" value="—" source="Tabel 2.A.1" />
            ) : (
              <FormField id="jumlahMahasiswaTs" label="Jumlah Mahasiswa saat TS" required error={errors.jumlahMahasiswaTs?.message}>
                <NumberInput
                  value={typeof jumlahMahasiswaTs === 'number' ? jumlahMahasiswaTs : undefined}
                  onChange={(value) => form.setValue('jumlahMahasiswaTs', value ?? '', { shouldValidate: true })}
                />
              </FormField>
            )}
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
