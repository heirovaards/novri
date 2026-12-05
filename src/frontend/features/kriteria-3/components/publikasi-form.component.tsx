'use client';

import { useRef, useState } from 'react';
import type { z } from 'zod';
import { useForm, useWatch } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { CircleX } from 'lucide-react';
import { publikasiSchema } from '@shared/schemas/kriteria-3/publikasi.schema';
import type { FileRef } from '@shared/types/file-ref.type';
import type { ResolvedYear } from '@shared/types/period.type';
import { jenisPublikasiOptions } from '@shared/constants/jenis-publikasi-options';
import { createPublikasiAction } from '@backend/features/kriteria-3/actions/create-publikasi.action';
import { updatePublikasiAction } from '@backend/features/kriteria-3/actions/update-publikasi.action';
import { searchPenelitianOptionsQuery } from '@backend/features/tridharma/queries/search-penelitian-options.query';
import type { PublikasiDetail } from '@backend/features/kriteria-3/queries/get-publikasi.query';
import { searchDosenOptionsQuery } from '@backend/features/master/queries/search-dosen-options.query';
import type { OwnDosenOption } from '@backend/features/kriteria-1/queries/get-own-dosen.query';
import { useActionForm } from '../../../shared/hooks/use-action-form';
import { useUnsavedChangesGuard } from '../../../shared/hooks/use-unsaved-changes-guard';
import { FormField } from '../../../shared/components/form/form-field.component';
import { Input } from '../../../shared/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '../../../shared/components/ui/select';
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

const NONE_VALUE = '__none__';

/** `z.input`, not `z.infer`: the nullable fields carry `.default()`. */
type PublikasiFormValues = z.input<typeof publikasiSchema>;

export type PublikasiFormProps = {
  open: boolean;
  /** `null` while adding a new row. */
  record: PublikasiDetail | null;
  /** The active period's TS-2/TS-1/TS years, for the Tahun Terbit picker. */
  years: ResolvedYear[];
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
 * The sheet for one Tabel 3.C.2 entry (PRD §8.25), built on `EwmpForm`'s DTPR-owned template.
 * Unlike EWMP, "Tahun Terbit" is a real pick (`YearSelect`, not auto-set from the period), and
 * many rows per DTPR are allowed, so there is no `excludeDosenIds`/`canAddMore` cap.
 */
export function PublikasiForm({ open, record, years, canPickDosen, fixedDosen, initialBukti, isKaprodi, readOnly, returnedBy, returnedAt, onClose, onSaved, onHistory }: PublikasiFormProps) {
  const summaryRef = useRef<HTMLDivElement>(null);
  const isCreate = !record;
  const [bukti, setBukti] = useState<FileRef[]>(initialBukti);
  const [dosenOption, setDosenOption] = useState<PersonOption[]>(record ? [{ id: record.dosenId, name: record.dosenNama, code: record.dosenNidn }] : []);
  const [tridharmaOption, setTridharmaOption] = useState<PickerOption | null>(record?.tridharmaId && record.tridharmaJudul ? { id: record.tridharmaId, label: record.tridharmaJudul } : null);

  const form = useForm<PublikasiFormValues>({
    // `raw: true` keeps the resolver's transformed type equal to the form's own input type, which
    // is what `useActionForm` expects, and sends the raw strings to the action — the server schema
    // is what turns a blank input into `null`.
    resolver: zodResolver(publikasiSchema, undefined, { raw: true }),
    defaultValues: {
      id: record?.id,
      rowVersion: record?.rowVersion,
      intent: 'draft',
      warningNotes: {},
      buktiFileIds: initialBukti.map((file) => file.id),
      dosenId: record?.dosenId ?? (canPickDosen ? '' : (fixedDosen?.id ?? '')),
      judul: record?.judul ?? '',
      jenis: (record?.jenis as PublikasiFormValues['jenis']) ?? '',
      academicYearId: record?.academicYearId ?? '',
      tridharmaId: record?.tridharmaId ?? '',
      urlDoi: record?.urlDoi ?? '',
    },
  });

  const { submitWithIntent, isSubmitting, pendingIntent, violations, errorMessage, warningNotes, setWarningNote, highlightMissingNotes } = useActionForm({
    form,
    action: isCreate ? createPublikasiAction : updatePublikasiAction,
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
  const jenis = useWatch({ control: form.control, name: 'jenis' });
  const academicYearId = useWatch({ control: form.control, name: 'academicYearId' });
  const buktiInvalid = violations.some((violation) => violation.field === 'bukti');

  return (
    <>
      <EntitySheet
        open={open}
        onOpenChange={(next) => !next && onClose()}
        onBeforeClose={guard.requestClose}
        title={isCreate ? 'Tambah Publikasi' : 'Publikasi'}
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

            <FormField id="judul" label="Judul Publikasi" required error={errors.judul?.message}>
              <Input id="judul" {...form.register('judul')} disabled={readOnly} />
            </FormField>

            <FormField id="jenis" label="Jenis Publikasi" required error={errors.jenis?.message}>
              <Select value={jenis || NONE_VALUE} onValueChange={(value) => form.setValue('jenis', value === NONE_VALUE ? '' : (value as PublikasiFormValues['jenis']), { shouldValidate: true, shouldDirty: true })} disabled={readOnly}>
                <SelectTrigger id="jenis" className="w-full">
                  <SelectValue placeholder="Pilih…" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={NONE_VALUE}>—</SelectItem>
                  {jenisPublikasiOptions.map((option) => (
                    <SelectItem key={option.value} value={option.value}>
                      {option.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </FormField>

            <FormField id="academicYearId" label="Tahun Terbit" required error={errors.academicYearId?.message}>
              <YearSelect id="academicYearId" years={years} value={academicYearId || undefined} onChange={(value) => form.setValue('academicYearId', value, { shouldValidate: true, shouldDirty: true })} disabled={readOnly} />
            </FormField>

            <FormField id="tridharmaId" label="Penelitian terkait" error={errors.tridharmaId?.message}>
              <OptionPicker value={tridharmaOption} onChange={handleTridharmaChange} onSearch={searchPenelitianOptionsQuery} placeholder="Cari judul penelitian…" disabled={readOnly} />
            </FormField>

            <FormField id="urlDoi" label="URL / DOI" error={errors.urlDoi?.message} help="Kemudahan internal, tidak ikut diekspor.">
              <Input id="urlDoi" {...form.register('urlDoi')} disabled={readOnly} />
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
