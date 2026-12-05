'use client';

import { useRef, useState } from 'react';
import type { z } from 'zod';
import { useForm, useWatch } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { CircleX } from 'lucide-react';
import { kerjasamaPenelitianSchema } from '@shared/schemas/kriteria-3/kerjasama-penelitian.schema';
import type { ResolvedYear } from '@shared/types/period.type';
import type { FileRef } from '@shared/types/file-ref.type';
import { createKerjasamaPenelitianAction } from '@backend/features/kriteria-3/actions/create-kerjasama-penelitian.action';
import { updateKerjasamaPenelitianAction } from '@backend/features/kriteria-3/actions/update-kerjasama-penelitian.action';
import { searchMitraOptionsQuery } from '@backend/features/master/queries/search-mitra-options.query';
import { searchDosenOptionsQuery } from '@backend/features/master/queries/search-dosen-options.query';
import type { KerjasamaPenelitianDetail } from '@backend/features/kriteria-3/queries/get-kerjasama-penelitian.query';
import type { OwnDosenOption } from '@backend/features/kriteria-1/queries/get-own-dosen.query';
import type { RefOptionPickerItem } from '@backend/features/master/queries/list-ref-options-for-form.query';
import { useActionForm } from '../../../shared/hooks/use-action-form';
import { useUnsavedChangesGuard } from '../../../shared/hooks/use-unsaved-changes-guard';
import { FormField } from '../../../shared/components/form/form-field.component';
import { NumberInput } from '../../../shared/components/form/number-input.component';
import { OptionPicker } from '../../../shared/components/form/option-picker.component';
import type { PickerOption } from '../../../shared/components/form/option-picker.component';
import { PersonPicker } from '../../../shared/components/form/person-picker.component';
import type { PersonOption } from '../../../shared/components/form/person-picker.component';
import { YearAmountGrid } from '../../../shared/components/form/year-amount-grid.component';
import { EvidenceUploader } from '../../../shared/components/form/evidence-uploader.component';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '../../../shared/components/ui/select';
import { Input } from '../../../shared/components/ui/input';
import { Alert, AlertDescription } from '../../../shared/components/ui/alert';
import { EntitySheet } from '../../../shared/components/overlay/entity-sheet.component';
import { ConfirmDialog } from '../../../shared/components/overlay/confirm-dialog.component';
import { EntryFormFooter } from '../../../shared/components/lkps/entry-form-footer.component';
import { ReturnNoteAlert } from '../../../shared/components/lkps/return-note-alert.component';
import { ValidationSummary } from '../../../shared/components/lkps/validation-summary.component';
import { TambahMitraDialog } from './tambah-mitra-dialog.component';

/** `z.input`, not `z.infer`: the nullable fields carry `.default()`. */
type KerjasamaPenelitianFormValues = z.input<typeof kerjasamaPenelitianSchema>;

/** PRD §8.24's Sumber column — three fixed strings, not worth a shared constant (same reasoning `TridharmaFormFields`'s own `SUMBER_OPTIONS` documents). */
const SUMBER_OPTIONS = [
  { value: 'L', label: 'L — Lokal/Wilayah' },
  { value: 'N', label: 'N — Nasional' },
  { value: 'I', label: 'I — Internasional' },
] as const;

const NONE_VALUE = '__none__';

export type KerjasamaPenelitianFormProps = {
  open: boolean;
  /** `null` while adding a new row. */
  record: KerjasamaPenelitianDetail | null;
  years: ResolvedYear[];
  mitraJenisOptions: RefOptionPickerItem[];
  initialBukti: FileRef[];
  /** `true` for Kaprodi/Admin Prodi (`entries.manage_all`): they get the full Penanggung Jawab picker, clearable to a Prodi-owned row. */
  canPickDosen: boolean;
  /** The signed-in DTPR's own Dosen, when `canPickDosen` is `false`; `null` otherwise. */
  fixedDosen: OwnDosenOption | null;
  /** `true` for Kaprodi/Admin Prodi (`master.manage`) — the only ones offered "Tambah mitra baru" inside the picker, per the import.run cautionary pattern: this is its own capability, not a reuse of `canPickDosen`, even though both resolve to the same two roles today. */
  canCreateMitra: boolean;
  isKaprodi: boolean;
  readOnly: boolean;
  returnedBy: string | null;
  returnedAt: Date | null;
  onClose: () => void;
  onSaved: () => void;
  onHistory?: () => void;
};

/**
 * The 3.C.1 Kerjasama Penelitian form (PRD §8.24) — the same shell/footer/guard pattern every
 * other table's form in this codebase uses (`EwmpForm`, `SumberDanaForm`), but its own fields:
 * unlike `tridharma`'s twin, `kerjasama` has no Ketua/Anggota/Mahasiswa/Jenis Hibah, so
 * `TridharmaFormFields` is not reused here.
 */
export function KerjasamaPenelitianForm({
  open,
  record,
  years,
  mitraJenisOptions,
  initialBukti,
  canPickDosen,
  fixedDosen,
  canCreateMitra,
  isKaprodi,
  readOnly,
  returnedBy,
  returnedAt,
  onClose,
  onSaved,
  onHistory,
}: KerjasamaPenelitianFormProps) {
  const summaryRef = useRef<HTMLDivElement>(null);
  const isCreate = !record;
  const [bukti, setBukti] = useState<FileRef[]>(initialBukti);
  const [mitra, setMitra] = useState<PickerOption | null>(record ? { id: record.mitraId, label: record.mitraNama } : null);
  const [dosen, setDosen] = useState<PersonOption[]>(
    record && record.dosenId && record.dosenNama && record.dosenNidn
      ? [{ id: record.dosenId, name: record.dosenNama, code: record.dosenNidn }]
      : !record && !canPickDosen && fixedDosen
        ? [{ id: fixedDosen.id, name: fixedDosen.nama, code: fixedDosen.nidn }]
        : [],
  );
  const [mitraDialogOpen, setMitraDialogOpen] = useState(false);

  const form = useForm<KerjasamaPenelitianFormValues>({
    // `raw: true` keeps the resolver's transformed type equal to the form's own input type, which
    // is what `useActionForm` expects, and sends the raw strings to the action — the server schema
    // is what turns a blank input into `null`.
    resolver: zodResolver(kerjasamaPenelitianSchema, undefined, { raw: true }),
    defaultValues: {
      id: record?.id,
      rowVersion: record?.rowVersion,
      intent: 'draft',
      warningNotes: {},
      buktiFileIds: initialBukti.map((file) => file.id),
      judul: record?.judul ?? '',
      mitraId: record?.mitraId ?? '',
      dosenId: record?.dosenId ?? (canPickDosen ? '' : (fixedDosen?.id ?? '')),
      sumberLingkup: record?.sumberLingkup ?? '',
      durasiTahun: record?.durasiTahun ?? '',
      pendanaan: record?.pendanaan ?? {},
    },
  });

  const { submitWithIntent, isSubmitting, pendingIntent, violations, errorMessage, warningNotes, setWarningNote, highlightMissingNotes } = useActionForm({
    form,
    action: isCreate ? createKerjasamaPenelitianAction : updateKerjasamaPenelitianAction,
    successMessageFor: (intent) => (intent === 'draft' ? 'Tersimpan sebagai draf.' : isKaprodi ? 'Tersimpan dan terverifikasi.' : 'Diajukan ke Kaprodi.'),
    onSuccess: onSaved,
  });

  const guard = useUnsavedChangesGuard({ isDirty: form.formState.isDirty, onDiscard: onClose });

  function save(intent: 'draft' | 'submit') {
    form.setValue('buktiFileIds', bukti.map((file) => file.id));
    form.setValue('intent', intent);
    void submitWithIntent(intent).then(() => summaryRef.current?.focus());
  }

  function handleMitraChange(value: PickerOption | null) {
    setMitra(value);
    form.setValue('mitraId', value?.id ?? '', { shouldDirty: true, shouldValidate: true });
  }

  function handleDosenChange(value: PersonOption[]) {
    setDosen(value);
    form.setValue('dosenId', value[0]?.id ?? '', { shouldDirty: true, shouldValidate: true });
  }

  const errors = form.formState.errors;
  // `useWatch` rather than `form.watch()`: the React Compiler cannot memoize a component that
  // calls the function `useForm()` hands back (react-hooks/incompatible-library).
  const judul = useWatch({ control: form.control, name: 'judul' });
  const sumberLingkup = useWatch({ control: form.control, name: 'sumberLingkup' });
  const durasiTahun = useWatch({ control: form.control, name: 'durasiTahun' });
  const pendanaan = useWatch({ control: form.control, name: 'pendanaan' }) ?? {};
  const buktiInvalid = violations.some((violation) => violation.field === 'bukti');

  return (
    <>
      <EntitySheet
        open={open}
        onOpenChange={(next) => !next && onClose()}
        onBeforeClose={guard.requestClose}
        title="Kerjasama Penelitian"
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
            <FormField id="judul" label="Judul Kerjasama" required error={errors.judul?.message}>
              <Input id="judul" value={judul} onChange={(event) => form.setValue('judul', event.target.value, { shouldDirty: true, shouldValidate: true })} />
            </FormField>

            <div className="flex flex-col gap-1.5">
              <span className="text-[13px] font-semibold text-foreground">
                Mitra Kerja Sama<span className="text-destructive"> *</span>
              </span>
              <OptionPicker
                value={mitra}
                onChange={handleMitraChange}
                onSearch={async (query) => {
                  const results = await searchMitraOptionsQuery(query);
                  return results.map((option) => ({ id: option.id, label: option.nama }));
                }}
                placeholder="Cari mitra…"
                footerAction={canCreateMitra ? { label: '+ Tambah mitra baru', onAction: () => setMitraDialogOpen(true) } : undefined}
                disabled={readOnly}
              />
              {errors.mitraId ? (
                <p className="flex items-center gap-1 text-[13px] leading-[19px] text-destructive">
                  <CircleX aria-hidden className="size-3.5" />
                  {errors.mitraId.message}
                </p>
              ) : null}
            </div>

            <div className="flex flex-col gap-1.5">
              <label htmlFor="dosenId" className="text-[13px] font-semibold text-foreground">
                Penanggung Jawab (DTPR)
              </label>
              {canPickDosen ? (
                <PersonPicker
                  value={dosen}
                  onChange={handleDosenChange}
                  onSearch={async (query) => {
                    const results = await searchDosenOptionsQuery(query);
                    return results.map((option) => ({ id: option.id, name: option.nama, code: option.nidn }));
                  }}
                  placeholder="Cari nama atau NIDN… (kosongkan untuk entri milik Prodi)"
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
                  {(errors.dosenId as { message?: string }).message}
                </p>
              ) : null}
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <FormField id="sumberLingkup" label="Sumber" required error={errors.sumberLingkup?.message}>
                <Select value={sumberLingkup || NONE_VALUE} onValueChange={(value) => form.setValue('sumberLingkup', value as 'L' | 'N' | 'I', { shouldDirty: true, shouldValidate: true })} disabled={readOnly}>
                  <SelectTrigger id="sumberLingkup" className="w-full">
                    <SelectValue placeholder="Pilih…" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value={NONE_VALUE} disabled>
                      Pilih…
                    </SelectItem>
                    {SUMBER_OPTIONS.map((option) => (
                      <SelectItem key={option.value} value={option.value}>
                        {option.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </FormField>

              <FormField id="durasiTahun" label="Durasi (Tahun)" required error={errors.durasiTahun?.message}>
                <NumberInput id="durasiTahun" value={durasiTahun === '' || durasiTahun === undefined ? undefined : Number(durasiTahun)} onChange={(next) => form.setValue('durasiTahun', next ?? '', { shouldDirty: true, shouldValidate: true })} />
              </FormField>
            </div>

            <div className="flex flex-col gap-1.5">
              <span className="text-[13px] font-semibold text-foreground">
                Pendanaan<span className="text-destructive"> *</span>
              </span>
              <YearAmountGrid idPrefix="pendanaan" years={years} values={pendanaan} onChange={(academicYearId, value) => form.setValue('pendanaan', { ...pendanaan, [academicYearId]: value }, { shouldDirty: true, shouldValidate: true })} mode="money" disabled={readOnly} />
              {(errors.pendanaan as { message?: string } | undefined)?.message ? <p className="text-[13px] leading-[19px] text-destructive">{(errors.pendanaan as { message?: string }).message}</p> : null}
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

      <TambahMitraDialog
        open={mitraDialogOpen}
        onOpenChange={setMitraDialogOpen}
        jenisOptions={mitraJenisOptions}
        onCreated={(created) => handleMitraChange(created)}
      />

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
