'use client';

import { useRef, useState } from 'react';
import type { z } from 'zod';
import { useForm, useWatch } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { timPenyusunSchema } from '@shared/schemas/identitas/tim-penyusun.schema';
import { createTimPenyusunAction } from '@backend/features/identitas/actions/create-tim-penyusun.action';
import { updateTimPenyusunAction } from '@backend/features/identitas/actions/update-tim-penyusun.action';
import { searchDosenOptionsQuery } from '@backend/features/master/queries/search-dosen-options.query';
import type { TimPenyusunDetail } from '@backend/features/identitas/queries/get-tim-penyusun.query';
import { useActionForm } from '../../../shared/hooks/use-action-form';
import { useUnsavedChangesGuard } from '../../../shared/hooks/use-unsaved-changes-guard';
import { FormField } from '../../../shared/components/form/form-field.component';
import { PersonPicker } from '../../../shared/components/form/person-picker.component';
import type { PersonOption } from '../../../shared/components/form/person-picker.component';
import { Input } from '../../../shared/components/ui/input';
import { Checkbox } from '../../../shared/components/ui/checkbox';
import { Alert, AlertDescription } from '../../../shared/components/ui/alert';
import { EntitySheet } from '../../../shared/components/overlay/entity-sheet.component';
import { ConfirmDialog } from '../../../shared/components/overlay/confirm-dialog.component';
import { EntryFormFooter } from '../../../shared/components/lkps/entry-form-footer.component';
import { ReturnNoteAlert } from '../../../shared/components/lkps/return-note-alert.component';
import { ValidationSummary } from '../../../shared/components/lkps/validation-summary.component';

/** `z.input`, not `z.infer`: `sudahTandaTangan` and the nullable fields carry `.default()`. */
type TimPenyusunFormValues = z.input<typeof timPenyusunSchema>;

export type TimPenyusunFormProps = {
  open: boolean;
  /** `null` while adding a new member. */
  record: TimPenyusunDetail | null;
  isKaprodi: boolean;
  readOnly: boolean;
  returnedBy: string | null;
  returnedAt: Date | null;
  onClose: () => void;
  onSaved: () => void;
  onHistory?: () => void;
};

export function TimPenyusunForm({ open, record, isKaprodi, readOnly, returnedBy, returnedAt, onClose, onSaved, onHistory }: TimPenyusunFormProps) {
  const summaryRef = useRef<HTMLDivElement>(null);
  const isCreate = !record;

  // The member row stores what was typed, so the picker only labels the link it already has.
  const [dosenOption, setDosenOption] = useState<PersonOption[]>(
    record?.dosenId ? [{ id: record.dosenId, name: record.nama ?? '', code: record.nidn ?? '' }] : [],
  );

  const form = useForm<TimPenyusunFormValues>({
    // `raw: true` keeps the resolver's transformed type equal to the form's own input type, which
    // is what `useActionForm` expects, and sends the raw strings to the action — the server schema
    // is what turns a blank input into `null`.
    resolver: zodResolver(timPenyusunSchema, undefined, { raw: true }),
    defaultValues: {
      id: record?.id,
      rowVersion: record?.rowVersion,
      intent: 'draft',
      warningNotes: {},
      dosenId: record?.dosenId ?? '',
      nama: record?.nama ?? '',
      nidn: record?.nidn ?? '',
      jabatan: record?.jabatan ?? '',
      tanggalPengisian: record?.tanggalPengisian ?? '',
      sudahTandaTangan: record?.sudahTandaTangan ?? false,
    },
  });

  const { submitWithIntent, isSubmitting, pendingIntent, violations, errorMessage, warningNotes, setWarningNote, highlightMissingNotes } = useActionForm({
    form,
    action: isCreate ? createTimPenyusunAction : updateTimPenyusunAction,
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
  const sudahTandaTangan = useWatch({ control: form.control, name: 'sudahTandaTangan' }) === true;

  return (
    <>
      <EntitySheet
        open={open}
        onOpenChange={(next) => !next && onClose()}
        onBeforeClose={guard.requestClose}
        title={isCreate ? 'Tambah Anggota Tim' : 'Ubah Anggota Tim'}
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
            <FormField id="dosenId" label="Dosen" help="Opsional. Memilih dosen mengisi Nama dan NIDN." error={errors.dosenId?.message}>
              <PersonPicker
                value={dosenOption}
                onChange={(next) => {
                  setDosenOption(next);
                  const picked = next[0];
                  form.setValue('dosenId', picked?.id ?? '', { shouldValidate: true, shouldDirty: true });
                  if (picked) {
                    form.setValue('nama', picked.name, { shouldValidate: true, shouldDirty: true });
                    form.setValue('nidn', picked.code, { shouldValidate: true, shouldDirty: true });
                  }
                }}
                onSearch={(search) => searchDosenOptionsQuery(search).then((rows) => rows.map((row) => ({ id: row.id, name: row.nama, code: row.nidn })))}
                placeholder="Cari nama atau NIDN…"
              />
            </FormField>
            <FormField id="nama" label="Nama" required error={errors.nama?.message}>
              <Input {...form.register('nama')} />
            </FormField>
            <FormField id="nidn" label="NIDN" required error={errors.nidn?.message}>
              <Input {...form.register('nidn')} />
            </FormField>
            <FormField id="jabatan" label="Jabatan" required help='Contoh: "Ketua Tim".' error={errors.jabatan?.message}>
              <Input {...form.register('jabatan')} />
            </FormField>
            <FormField id="tanggalPengisian" label="Tanggal Pengisian" required error={errors.tanggalPengisian?.message}>
              <Input type="date" {...form.register('tanggalPengisian')} />
            </FormField>

            <div className="flex flex-col gap-1.5">
              <label className="flex items-center gap-2 text-[13px] font-semibold text-foreground">
                <Checkbox
                  checked={sudahTandaTangan}
                  disabled={readOnly}
                  onCheckedChange={(checked) => form.setValue('sudahTandaTangan', checked === true, { shouldValidate: true, shouldDirty: true })}
                />
                Sudah menandatangani
              </label>
              <p className="text-[13px] leading-[19px] text-muted-foreground">Catatan internal; kolom Tanda Tangan pada tabel resmi tetap kosong.</p>
            </div>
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
