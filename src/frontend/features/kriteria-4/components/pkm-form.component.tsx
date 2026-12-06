'use client';

import { useRef, useState } from 'react';
import type { z } from 'zod';
import { useForm, useWatch } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { pkmSchema } from '@shared/schemas/kriteria-4/pkm.schema';
import type { ResolvedYear } from '@shared/types/period.type';
import type { FileRef } from '@shared/types/file-ref.type';
import { createPkmAction } from '@backend/features/kriteria-4/actions/create-pkm.action';
import { updatePkmAction } from '@backend/features/kriteria-4/actions/update-pkm.action';
import { searchDosenOptionsQuery } from '@backend/features/master/queries/search-dosen-options.query';
import { searchMahasiswaOptionsQuery } from '@backend/features/master/queries/search-mahasiswa-options.query';
import type { PkmDetail } from '@backend/features/kriteria-4/queries/get-pkm.query';
import type { LinkedOutputRow } from '@backend/features/tridharma/queries/list-linked-outputs.query';
import type { OwnDosenOption } from '@backend/features/kriteria-1/queries/get-own-dosen.query';
import type { RefOptionPickerItem } from '@backend/features/master/queries/list-ref-options-for-form.query';
import type { PersonOption } from '../../../shared/components/form/person-picker.component';
import { useActionForm } from '../../../shared/hooks/use-action-form';
import { useUnsavedChangesGuard } from '../../../shared/hooks/use-unsaved-changes-guard';
import { Alert, AlertDescription } from '../../../shared/components/ui/alert';
import { EntitySheet } from '../../../shared/components/overlay/entity-sheet.component';
import { ConfirmDialog } from '../../../shared/components/overlay/confirm-dialog.component';
import { EntryFormFooter } from '../../../shared/components/lkps/entry-form-footer.component';
import { ReturnNoteAlert } from '../../../shared/components/lkps/return-note-alert.component';
import { ValidationSummary } from '../../../shared/components/lkps/validation-summary.component';
import { LinkedOutputsPanel } from '../../tridharma/components/linked-outputs-panel.component';
import { TridharmaFormFields } from '../../tridharma/components/tridharma-form-fields.component';

/** `z.input`, not `z.infer`: the nullable fields carry `.default()`. */
type PkmFormValues = z.input<typeof pkmSchema>;

function toPersonOption(dosen: { id: string; nama: string; nidn: string }): PersonOption {
  return { id: dosen.id, name: dosen.nama, code: dosen.nidn };
}

export type PkmFormProps = {
  open: boolean;
  /** `null` while adding a new row. */
  record: PkmDetail | null;
  linkedOutputs: LinkedOutputRow[];
  years: ResolvedYear[];
  jenisHibahOptions: RefOptionPickerItem[];
  initialBukti: FileRef[];
  /** `true` for Kaprodi/Admin Prodi (`entries.manage_all`): they get the full Ketua picker. */
  canPickDosen: boolean;
  /** The signed-in DTPR's own Dosen, when `canPickDosen` is `false`; `null` otherwise. */
  fixedDosen: OwnDosenOption | null;
  isKaprodi: boolean;
  readOnly: boolean;
  returnedBy: string | null;
  returnedAt: Date | null;
  onClose: () => void;
  onSaved: () => void;
  onHistory?: () => void;
};

/**
 * The 4.A.2 PkM form (PRD §8.28) — `TridharmaFormFields` plus the read-only
 * "Diseminasi terkait"/"HKI terkait" side-sheet panel, the same shell/footer/guard pattern every
 * other table's form in this codebase uses (`PenelitianForm`, `EwmpForm`). Labels differ from
 * `PenelitianForm` only where PRD §8.28 renames them: "Judul PkM", "Jenis Hibah PkM", "Sumber
 * Dana" — Ketua keeps its default "Ketua" label (not renamed by the instrument).
 */
export function PkmForm({
  open,
  record,
  linkedOutputs,
  years,
  jenisHibahOptions,
  initialBukti,
  canPickDosen,
  fixedDosen,
  isKaprodi,
  readOnly,
  returnedBy,
  returnedAt,
  onClose,
  onSaved,
  onHistory,
}: PkmFormProps) {
  const summaryRef = useRef<HTMLDivElement>(null);
  const isCreate = !record;
  const [bukti, setBukti] = useState<FileRef[]>(initialBukti);
  const [ketua, setKetua] = useState<PersonOption[]>(record ? [toPersonOption({ id: record.ketua.id, nama: record.ketua.nama, nidn: record.ketua.code })] : canPickDosen ? [] : fixedDosen ? [toPersonOption({ id: fixedDosen.id, nama: fixedDosen.nama, nidn: fixedDosen.nidn })] : []);
  const [anggota, setAnggota] = useState<PersonOption[]>(record ? record.anggota.map((dosen) => toPersonOption({ id: dosen.id, nama: dosen.nama, nidn: dosen.code })) : []);
  const [mahasiswa, setMahasiswa] = useState<PersonOption[]>(record ? record.mahasiswa.map((row) => ({ id: row.id, name: row.nama, code: row.code })) : []);

  const form = useForm<PkmFormValues>({
    // `raw: true` keeps the resolver's transformed type equal to the form's own input type, which
    // is what `useActionForm` expects, and sends the raw strings to the action — the server schema
    // is what turns a blank input into `null`.
    resolver: zodResolver(pkmSchema, undefined, { raw: true }),
    defaultValues: {
      id: record?.id,
      rowVersion: record?.rowVersion,
      intent: 'draft',
      warningNotes: {},
      buktiFileIds: initialBukti.map((file) => file.id),
      judul: record?.judul ?? '',
      ketuaDosenId: record?.ketua.id ?? (canPickDosen ? '' : (fixedDosen?.id ?? '')),
      anggotaDosenIds: record?.anggota.map((dosen) => dosen.id) ?? [],
      mahasiswaIds: record?.mahasiswa.map((row) => row.id) ?? [],
      jenisHibahId: record?.jenisHibahId ?? '',
      sumberLingkup: record?.sumberLingkup ?? '',
      durasiTahun: record?.durasiTahun ?? '',
      pendanaan: record?.pendanaan ?? {},
    },
  });

  const { submitWithIntent, isSubmitting, pendingIntent, violations, errorMessage, warningNotes, setWarningNote, highlightMissingNotes } = useActionForm({
    form,
    action: isCreate ? createPkmAction : updatePkmAction,
    successMessageFor: (intent) => (intent === 'draft' ? 'Tersimpan sebagai draf.' : isKaprodi ? 'Tersimpan dan terverifikasi.' : 'Diajukan ke Kaprodi.'),
    onSuccess: onSaved,
  });

  const guard = useUnsavedChangesGuard({ isDirty: form.formState.isDirty, onDiscard: onClose });

  function save(intent: 'draft' | 'submit') {
    form.setValue('buktiFileIds', bukti.map((file) => file.id));
    form.setValue('intent', intent);
    void submitWithIntent(intent).then(() => summaryRef.current?.focus());
  }

  function handleKetuaChange(value: PersonOption[]) {
    setKetua(value);
    form.setValue('ketuaDosenId', value[0]?.id ?? '', { shouldDirty: true, shouldValidate: true });
  }

  function handleAnggotaChange(value: PersonOption[]) {
    setAnggota(value);
    form.setValue(
      'anggotaDosenIds',
      value.map((option) => option.id),
      { shouldDirty: true, shouldValidate: true },
    );
  }

  function handleMahasiswaChange(value: PersonOption[]) {
    setMahasiswa(value);
    form.setValue(
      'mahasiswaIds',
      value.map((option) => option.id),
      { shouldDirty: true, shouldValidate: true },
    );
  }

  const errors = form.formState.errors;
  // `useWatch` rather than `form.watch()`: the React Compiler cannot memoize a component that
  // calls the function `useForm()` hands back (react-hooks/incompatible-library).
  const judul = useWatch({ control: form.control, name: 'judul' });
  const ketuaDosenId = useWatch({ control: form.control, name: 'ketuaDosenId' });
  const jenisHibahId = useWatch({ control: form.control, name: 'jenisHibahId' });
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
        title={isCreate ? 'Tambah PkM' : 'PkM DTPR'}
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

          <TridharmaFormFields
            judulLabel="Judul PkM"
            judul={judul}
            onJudulChange={(value) => form.setValue('judul', value, { shouldDirty: true, shouldValidate: true })}
            judulError={errors.judul?.message}
            ketua={ketua}
            onKetuaChange={handleKetuaChange}
            onSearchKetua={async (query) => {
              const results = await searchDosenOptionsQuery(query);
              return results.map((dosen) => toPersonOption(dosen));
            }}
            canPickKetua={canPickDosen}
            fixedKetua={fixedDosen ? toPersonOption(fixedDosen) : null}
            ketuaError={(errors.ketuaDosenId as { message?: string } | undefined)?.message}
            anggota={anggota}
            onAnggotaChange={handleAnggotaChange}
            onSearchAnggota={async (query) => {
              const results = await searchDosenOptionsQuery(query);
              return results.filter((dosen) => dosen.id !== ketuaDosenId).map((dosen) => toPersonOption(dosen));
            }}
            mahasiswa={mahasiswa}
            onMahasiswaChange={handleMahasiswaChange}
            onSearchMahasiswa={async (query) => {
              const results = await searchMahasiswaOptionsQuery(query);
              return results.map((mhs) => ({ id: mhs.id, name: mhs.nama, code: mhs.nim }));
            }}
            jenisHibahLabel="Jenis Hibah PkM"
            jenisHibahId={jenisHibahId || null}
            onJenisHibahChange={(value) => form.setValue('jenisHibahId', value ?? '', { shouldDirty: true, shouldValidate: true })}
            jenisHibahOptions={jenisHibahOptions}
            jenisHibahError={errors.jenisHibahId?.message}
            sumberLabel="Sumber Dana"
            sumberLingkup={sumberLingkup || ''}
            onSumberLingkupChange={(value) => form.setValue('sumberLingkup', value, { shouldDirty: true, shouldValidate: true })}
            sumberError={errors.sumberLingkup?.message}
            durasiTahun={durasiTahun === '' || durasiTahun === undefined ? '' : Number(durasiTahun)}
            onDurasiTahunChange={(value) => form.setValue('durasiTahun', value, { shouldDirty: true, shouldValidate: true })}
            durasiError={errors.durasiTahun?.message}
            years={years}
            pendanaan={pendanaan}
            onPendanaanChange={(academicYearId, value) => form.setValue('pendanaan', { ...pendanaan, [academicYearId]: value }, { shouldDirty: true, shouldValidate: true })}
            bukti={bukti}
            onBuktiChange={setBukti}
            buktiInvalid={buktiInvalid}
            readOnly={readOnly}
          />

          <LinkedOutputsPanel rows={linkedOutputs} />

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
