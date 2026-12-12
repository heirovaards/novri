'use client';

import { useRef, useState } from 'react';
import type { z } from 'zod';
import { useForm, useWatch } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { jabatanFungsionalValues } from '@shared/constants/jabatan-fungsional-values';
import { pendidikanTerakhirValues } from '@shared/constants/pendidikan-terakhir-values';
import { pimpinanUnitSchema } from '@shared/schemas/kriteria-1/pimpinan-unit.schema';
import type { FileRef } from '@shared/types/file-ref.type';
import { createPimpinanUnitAction } from '@backend/features/kriteria-1/actions/create-pimpinan-unit.action';
import { updatePimpinanUnitAction } from '@backend/features/kriteria-1/actions/update-pimpinan-unit.action';
import { getDosenPrefillAction } from '@backend/features/kriteria-1/actions/get-dosen-prefill.action';
import { searchDosenOptionsQuery } from '@backend/features/master/queries/search-dosen-options.query';
import type { PimpinanUnitDetail } from '@backend/features/kriteria-1/queries/get-pimpinan-unit.query';
import { useActionForm } from '../../../shared/hooks/use-action-form';
import { useUnsavedChangesGuard } from '../../../shared/hooks/use-unsaved-changes-guard';
import { FormField } from '../../../shared/components/form/form-field.component';
import { PersonPicker } from '../../../shared/components/form/person-picker.component';
import type { PersonOption } from '../../../shared/components/form/person-picker.component';
import { EvidenceUploader } from '../../../shared/components/form/evidence-uploader.component';
import { Input } from '../../../shared/components/ui/input';
import { Textarea } from '../../../shared/components/ui/textarea';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '../../../shared/components/ui/select';
import { Alert, AlertDescription } from '../../../shared/components/ui/alert';
import { EntitySheet } from '../../../shared/components/overlay/entity-sheet.component';
import { ConfirmDialog } from '../../../shared/components/overlay/confirm-dialog.component';
import { EntryFormFooter } from '../../../shared/components/lkps/entry-form-footer.component';
import { ReturnNoteAlert } from '../../../shared/components/lkps/return-note-alert.component';
import { ValidationSummary } from '../../../shared/components/lkps/validation-summary.component';

/** `z.input`, not `z.infer`: the nullable fields carry `.default()`. */
type PimpinanUnitFormValues = z.input<typeof pimpinanUnitSchema>;

const NONE_VALUE = '__none__';

export type PimpinanUnitFormProps = {
  open: boolean;
  /** `null` while adding a new row. */
  record: PimpinanUnitDetail | null;
  initialBukti: FileRef[];
  isKaprodi: boolean;
  readOnly: boolean;
  returnedBy: string | null;
  returnedAt: Date | null;
  onClose: () => void;
  onSaved: () => void;
  onHistory?: () => void;
};

export function PimpinanUnitForm({ open, record, initialBukti, isKaprodi, readOnly, returnedBy, returnedAt, onClose, onSaved, onHistory }: PimpinanUnitFormProps) {
  const summaryRef = useRef<HTMLDivElement>(null);
  const isCreate = !record;
  const [bukti, setBukti] = useState<FileRef[]>(initialBukti);
  const [dosenOption, setDosenOption] = useState<PersonOption[]>([]);

  const form = useForm<PimpinanUnitFormValues>({
    // `raw: true` keeps the resolver's transformed type equal to the form's own input type, which
    // is what `useActionForm` expects, and sends the raw strings to the action — the server schema
    // is what turns a blank input into `null`.
    resolver: zodResolver(pimpinanUnitSchema, undefined, { raw: true }),
    defaultValues: {
      id: record?.id,
      rowVersion: record?.rowVersion,
      intent: 'draft',
      warningNotes: {},
      buktiFileIds: initialBukti.map((file) => file.id),
      unitKerja: record?.unitKerja ?? '',
      dosenId: record?.dosenId ?? '',
      namaKetua: record?.namaKetua ?? '',
      periodeJabatan: record?.periodeJabatan ?? '',
      pendidikanTerakhir: (record?.pendidikanTerakhir ?? '') as PimpinanUnitFormValues['pendidikanTerakhir'],
      jabatanFungsional: (record?.jabatanFungsional ?? '') as PimpinanUnitFormValues['jabatanFungsional'],
      tupoksi: record?.tupoksi ?? '',
    },
  });

  const { submitWithIntent, isSubmitting, pendingIntent, violations, errorMessage, warningNotes, setWarningNote, highlightMissingNotes } = useActionForm({
    form,
    action: isCreate ? createPimpinanUnitAction : updatePimpinanUnitAction,
    successMessageFor: (intent) => (intent === 'draft' ? 'Tersimpan sebagai draf.' : isKaprodi ? 'Tersimpan dan terverifikasi.' : 'Diajukan ke Kaprodi.'),
    onSuccess: onSaved,
  });

  const guard = useUnsavedChangesGuard({ isDirty: form.formState.isDirty, onDiscard: onClose });

  function save(intent: 'draft' | 'submit') {
    form.setValue('buktiFileIds', bukti.map((file) => file.id));
    form.setValue('intent', intent);
    void submitWithIntent(intent).then(() => summaryRef.current?.focus());
  }

  async function handleDosenChange(value: PersonOption[]) {
    setDosenOption(value);
    const selected = value[0];
    form.setValue('dosenId', selected?.id ?? '', { shouldDirty: true });
    if (!selected) return;

    const before = {
      namaKetua: form.getValues('namaKetua'),
      pendidikanTerakhir: form.getValues('pendidikanTerakhir'),
      jabatanFungsional: form.getValues('jabatanFungsional'),
    };
    const result = await getDosenPrefillAction(selected.id);
    if (!result.ok) return;
    // A one-time starting point, still editable afterward (PRD §8.5) — never re-applied once the
    // user has changed these fields on their own, which includes an edit made while this request
    // was still in flight: each field is only filled if it still holds what it did before.
    if (form.getValues('namaKetua') === before.namaKetua) form.setValue('namaKetua', result.data.namaKetua, { shouldDirty: true, shouldValidate: true });
    if (form.getValues('pendidikanTerakhir') === before.pendidikanTerakhir) {
      form.setValue('pendidikanTerakhir', (result.data.pendidikanTerakhir ?? '') as PimpinanUnitFormValues['pendidikanTerakhir'], { shouldDirty: true, shouldValidate: true });
    }
    if (form.getValues('jabatanFungsional') === before.jabatanFungsional) {
      form.setValue('jabatanFungsional', (result.data.jabatanFungsional ?? '') as PimpinanUnitFormValues['jabatanFungsional'], { shouldDirty: true, shouldValidate: true });
    }
  }

  const errors = form.formState.errors;
  // `useWatch` rather than `form.watch()`: the React Compiler cannot memoize a component that
  // calls the function `useForm()` hands back (react-hooks/incompatible-library).
  const pendidikanTerakhir = useWatch({ control: form.control, name: 'pendidikanTerakhir' });
  const jabatanFungsional = useWatch({ control: form.control, name: 'jabatanFungsional' });

  return (
    <>
      <EntitySheet
        open={open}
        onOpenChange={(next) => !next && onClose()}
        onBeforeClose={guard.requestClose}
        title="Pimpinan Unit"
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
            <FormField id="unitKerja" label="Unit Kerja" required error={errors.unitKerja?.message} help='Contoh: "Fakultas", "Program Studi", "Unit Penjaminan Mutu".'>
              <Input {...form.register('unitKerja')} />
            </FormField>

            <div className="flex flex-col gap-1.5">
              <span className="text-[13px] font-semibold text-foreground">Dosen</span>
              <PersonPicker
                value={dosenOption}
                onChange={handleDosenChange}
                onSearch={async (query) => (await searchDosenOptionsQuery(query)).map((dosen) => ({ id: dosen.id, name: dosen.nama, code: dosen.nidn }))}
                placeholder="Opsional — pilih untuk mengisi otomatis"
                disabled={readOnly}
              />
              <p className="text-[13px] leading-[19px] text-muted-foreground">Mengisi otomatis Nama Ketua, Pendidikan Terakhir dan Jabatan Fungsional di bawah; tetap dapat diubah.</p>
            </div>

            <FormField id="namaKetua" label="Nama Ketua" required error={errors.namaKetua?.message}>
              <Input {...form.register('namaKetua')} />
            </FormField>
            <FormField id="periodeJabatan" label="Periode Jabatan" required help='Contoh: "2023–2027".' error={errors.periodeJabatan?.message}>
              <Input {...form.register('periodeJabatan')} />
            </FormField>

            <FormField id="pendidikanTerakhir" label="Pendidikan Terakhir" required error={errors.pendidikanTerakhir?.message}>
              <Select
                value={pendidikanTerakhir || NONE_VALUE}
                onValueChange={(value) => form.setValue('pendidikanTerakhir', (value === NONE_VALUE ? '' : value) as PimpinanUnitFormValues['pendidikanTerakhir'], { shouldValidate: true })}
              >
                <SelectTrigger id="pendidikanTerakhir" className="w-full">
                  <SelectValue placeholder="Pilih…" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={NONE_VALUE}>—</SelectItem>
                  {pendidikanTerakhirValues.map((option) => (
                    <SelectItem key={option} value={option}>
                      {option}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </FormField>

            <FormField id="jabatanFungsional" label="Jabatan Fungsional" required error={errors.jabatanFungsional?.message}>
              <Select
                value={jabatanFungsional || NONE_VALUE}
                onValueChange={(value) => form.setValue('jabatanFungsional', (value === NONE_VALUE ? '' : value) as PimpinanUnitFormValues['jabatanFungsional'], { shouldValidate: true })}
              >
                <SelectTrigger id="jabatanFungsional" className="w-full">
                  <SelectValue placeholder="Pilih…" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={NONE_VALUE}>Belum dipilih</SelectItem>
                  {jabatanFungsionalValues.map((option) => (
                    <SelectItem key={option} value={option}>
                      {option}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </FormField>

            <FormField id="tupoksi" label="Tugas Pokok dan Fungsi" required error={errors.tupoksi?.message}>
              <Textarea rows={4} {...form.register('tupoksi')} />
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
