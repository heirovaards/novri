'use client';

import { useRef, useState } from 'react';
import type { z } from 'zod';
import { useForm, useWatch } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { CircleX } from 'lucide-react';
import { hkiPkmSchema } from '@shared/schemas/kriteria-4/hki-pkm.schema';
import type { FileRef } from '@shared/types/file-ref.type';
import type { ResolvedYear } from '@shared/types/period.type';
import { createHkiPkmAction } from '@backend/features/kriteria-4/actions/create-hki-pkm.action';
import { updateHkiPkmAction } from '@backend/features/kriteria-4/actions/update-hki-pkm.action';
import { searchPkmOptionsQuery } from '@backend/features/tridharma/queries/search-pkm-options.query';
import type { HkiPkmDetail } from '@backend/features/kriteria-4/queries/get-hki-pkm.query';
import { searchDosenOptionsQuery } from '@backend/features/master/queries/search-dosen-options.query';
import type { OwnDosenOption } from '@backend/features/kriteria-1/queries/get-own-dosen.query';
import type { RefOptionPickerItem } from '@backend/features/master/queries/list-ref-options-for-form.query';
import { useActionForm } from '../../../shared/hooks/use-action-form';
import { useUnsavedChangesGuard } from '../../../shared/hooks/use-unsaved-changes-guard';
import { FormField } from '../../../shared/components/form/form-field.component';
import { Input } from '../../../shared/components/ui/input';
import { RefSelect } from '../../../shared/components/form/ref-select.component';
import { PersonPicker } from '../../../shared/components/form/person-picker.component';
import type { PersonOption } from '../../../shared/components/form/person-picker.component';
import { OptionPicker } from '../../../shared/components/form/option-picker.component';
import type { PickerOption } from '../../../shared/components/form/option-picker.component';
import { YearSelect } from '../../../shared/components/form/year-select.component';
import { EvidenceUploader } from '../../../shared/components/form/evidence-uploader.component';
import { Alert, AlertDescription } from '../../../shared/components/ui/alert';
import { EntitySheet } from '../../../shared/components/overlay/entity-sheet.component';
import { ConfirmDialog } from '../../../shared/components/overlay/confirm-dialog.component';
import { EntryFormFooter } from '../../../shared/components/lkps/entry-form-footer.component';
import { ReturnNoteAlert } from '../../../shared/components/lkps/return-note-alert.component';
import { ValidationSummary } from '../../../shared/components/lkps/validation-summary.component';

/** `z.input`, not `z.infer`: the nullable fields carry `.default()`. */
type HkiPkmFormValues = z.input<typeof hkiPkmSchema>;

export type HkiPkmFormProps = {
  open: boolean;
  /** `null` while adding a new row. */
  record: HkiPkmDetail | null;
  /** The active period's TS-2/TS-1/TS years, for the Tahun Perolehan picker. */
  years: ResolvedYear[];
  jenisHkiOptions: RefOptionPickerItem[];
  /** `true` for Kaprodi/Admin Prodi (`entries.manage_all`): they get the full DTPR picker. */
  canPickDosen: boolean;
  /** The signed-in DTPR's own Dosen, when `canPickDosen` is `false`; `null` otherwise. */
  fixedDosen: OwnDosenOption | null;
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
 * The sheet for one Tabel 4.C.3 entry (PRD §8.31, "identical to §8.26") — field-for-field copy of
 * `HkiPenelitianForm`, the `kind: 'pkm'` twin. The only real difference is the optional link's
 * source: `searchPkmOptionsQuery` (DTPR-filtered 4.A.2 PkM rows) instead of
 * `searchPenelitianOptionsQuery` — both return the same `{id, label}` shape, so the `OptionPicker`
 * below is unchanged except for which function it calls.
 */
export function HkiPkmForm({ open, record, years, jenisHkiOptions, canPickDosen, fixedDosen, initialBukti, isKaprodi, readOnly, returnedBy, returnedAt, onClose, onSaved, onHistory }: HkiPkmFormProps) {
  const summaryRef = useRef<HTMLDivElement>(null);
  const isCreate = !record;
  const [bukti, setBukti] = useState<FileRef[]>(initialBukti);
  const [dosenOption, setDosenOption] = useState<PersonOption[]>(record ? [{ id: record.dosenId, name: record.dosenNama, code: record.dosenNidn }] : []);
  const [tridharmaOption, setTridharmaOption] = useState<PickerOption | null>(record?.tridharmaId && record.tridharmaJudul ? { id: record.tridharmaId, label: record.tridharmaJudul } : null);

  const form = useForm<HkiPkmFormValues>({
    // `raw: true` keeps the resolver's transformed type equal to the form's own input type, which
    // is what `useActionForm` expects, and sends the raw strings to the action — the server schema
    // is what turns a blank input into `null`.
    resolver: zodResolver(hkiPkmSchema, undefined, { raw: true }),
    defaultValues: {
      id: record?.id,
      rowVersion: record?.rowVersion,
      intent: 'draft',
      warningNotes: {},
      buktiFileIds: initialBukti.map((file) => file.id),
      judul: record?.judul ?? '',
      jenisId: record?.jenisId ?? '',
      dosenId: record?.dosenId ?? (canPickDosen ? '' : (fixedDosen?.id ?? '')),
      academicYearId: record?.academicYearId ?? '',
      tridharmaId: record?.tridharmaId ?? '',
    },
  });

  const { submitWithIntent, isSubmitting, pendingIntent, violations, errorMessage, warningNotes, setWarningNote, highlightMissingNotes } = useActionForm({
    form,
    action: isCreate ? createHkiPkmAction : updateHkiPkmAction,
    successMessageFor: (intent) => (intent === 'draft' ? 'Tersimpan sebagai draf.' : isKaprodi ? 'Tersimpan dan terverifikasi.' : 'Diajukan ke Kaprodi.'),
    onSuccess: onSaved,
  });

  const guard = useUnsavedChangesGuard({ isDirty: form.formState.isDirty, onDiscard: onClose });

  function save(intent: 'draft' | 'submit') {
    form.setValue('buktiFileIds', bukti.map((file) => file.id));
    form.setValue('intent', intent);
    void submitWithIntent(intent).then(() => summaryRef.current?.focus());
  }

  function handleDosenChange(value: PersonOption[]) {
    setDosenOption(value);
    form.setValue('dosenId', value[0]?.id ?? '', { shouldDirty: true, shouldValidate: true });
  }

  function handleTridharmaChange(value: PickerOption | null) {
    setTridharmaOption(value);
    form.setValue('tridharmaId', value?.id ?? '', { shouldDirty: true, shouldValidate: true });
  }

  const errors = form.formState.errors;
  // `useWatch` rather than `form.watch()`: the React Compiler cannot memoize a component that
  // calls the function `useForm()` hands back (react-hooks/incompatible-library).
  const jenisId = useWatch({ control: form.control, name: 'jenisId' });
  const academicYearId = useWatch({ control: form.control, name: 'academicYearId' });
  const buktiInvalid = violations.some((violation) => violation.field === 'bukti');

  return (
    <>
      <EntitySheet
        open={open}
        onOpenChange={(next) => !next && onClose()}
        onBeforeClose={guard.requestClose}
        title={isCreate ? 'Tambah HKI PkM' : 'HKI PkM'}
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
            <FormField id="judul" label="Judul" required error={errors.judul?.message}>
              <Input id="judul" {...form.register('judul')} disabled={readOnly} />
            </FormField>

            <FormField id="jenisId" label="Jenis HKI" required error={errors.jenisId?.message}>
              <RefSelect allowEmpty={false} value={jenisId} onChange={(value) => form.setValue('jenisId', value ?? '', { shouldValidate: true, shouldDirty: true })} options={jenisHkiOptions} disabled={readOnly} />
            </FormField>

            <div className="flex flex-col gap-1.5">
              <label htmlFor="dosenId" className="text-[13px] font-semibold text-foreground">
                Nama DTPR<span className="text-destructive"> *</span>
              </label>
              {canPickDosen ? (
                <PersonPicker
                  value={dosenOption}
                  onChange={handleDosenChange}
                  onSearch={async (query) => {
                    const results = await searchDosenOptionsQuery(query);
                    return results.map((dosen) => ({ id: dosen.id, name: dosen.nama, code: dosen.nidn }));
                  }}
                  placeholder="Cari nama atau NIDN…"
                  disabled={readOnly}
                />
              ) : (
                <div id="dosenId" className="flex items-center rounded-md border border-input bg-muted px-3 py-2 text-sm">
                  {fixedDosen ? (
                    <span>
                      {fixedDosen.nama} <span className="text-muted-foreground">· {fixedDosen.nidn}</span>
                    </span>
                  ) : (
                    <span className="text-muted-foreground">Akun Anda belum tertaut ke data Dosen.</span>
                  )}
                </div>
              )}
              {errors.dosenId ? (
                <p className="flex items-center gap-1 text-[13px] leading-[19px] text-destructive">
                  <CircleX aria-hidden className="size-3.5" />
                  {errors.dosenId.message}
                </p>
              ) : null}
            </div>

            <FormField id="academicYearId" label="Tahun Perolehan" required error={errors.academicYearId?.message}>
              <YearSelect id="academicYearId" years={years} value={academicYearId || undefined} onChange={(value) => form.setValue('academicYearId', value, { shouldValidate: true, shouldDirty: true })} disabled={readOnly} />
            </FormField>

            <FormField id="tridharmaId" label="PkM terkait" error={errors.tridharmaId?.message}>
              <OptionPicker value={tridharmaOption} onChange={handleTridharmaChange} onSearch={searchPkmOptionsQuery} placeholder="Cari judul PkM…" disabled={readOnly} />
            </FormField>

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
