'use client';

import { useEffect, useRef, useState } from 'react';
import type { z } from 'zod';
import { useForm, useWatch } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { CircleX } from 'lucide-react';
import { ewmpSchema } from '@shared/schemas/kriteria-1/ewmp.schema';
import type { FileRef } from '@shared/types/file-ref.type';
import { createEwmpAction } from '@backend/features/kriteria-1/actions/create-ewmp.action';
import { updateEwmpAction } from '@backend/features/kriteria-1/actions/update-ewmp.action';
import { getSuggestedSksManajemenAction } from '@backend/features/kriteria-1/actions/get-suggested-sks-manajemen.action';
import { searchDosenOptionsQuery } from '@backend/features/master/queries/search-dosen-options.query';
import type { EwmpDetail } from '@backend/features/kriteria-1/queries/get-ewmp.query';
import type { OwnDosenOption } from '@backend/features/kriteria-1/queries/get-own-dosen.query';
import { useActionForm } from '../../../shared/hooks/use-action-form';
import { useUnsavedChangesGuard } from '../../../shared/hooks/use-unsaved-changes-guard';
import { FormField } from '../../../shared/components/form/form-field.component';
import { NumberInput } from '../../../shared/components/form/number-input.component';
import { PersonPicker } from '../../../shared/components/form/person-picker.component';
import type { PersonOption } from '../../../shared/components/form/person-picker.component';
import { EvidenceUploader } from '../../../shared/components/form/evidence-uploader.component';
import { Alert, AlertDescription } from '../../../shared/components/ui/alert';
import { EntitySheet } from '../../../shared/components/overlay/entity-sheet.component';
import { ConfirmDialog } from '../../../shared/components/overlay/confirm-dialog.component';
import { EntryFormFooter } from '../../../shared/components/lkps/entry-form-footer.component';
import { ReturnNoteAlert } from '../../../shared/components/lkps/return-note-alert.component';
import { ValidationSummary } from '../../../shared/components/lkps/validation-summary.component';
import { DerivedField } from '../../../shared/components/lkps/derived-field.component';

/** `z.input`, not `z.infer`: the nullable decimal fields carry `.default()`. */
type EwmpFormValues = z.input<typeof ewmpSchema>;

/** PRD §8.8's "SKS Pengajaran Pada" column group. */
const PENGAJARAN_FIELDS = [
  { key: 'sksPsSendiri', label: 'PS Sendiri' },
  { key: 'sksPsLainPtSendiri', label: 'PS Lain, PT Sendiri' },
  { key: 'sksPtLain', label: 'PT Lain' },
] as const;

/** PRD §8.8's "SKS Manajemen" column group. */
const MANAJEMEN_FIELDS = [
  { key: 'sksManPtSendiri', label: 'PT Sendiri' },
  { key: 'sksManPtLain', label: 'PT Lain' },
] as const;

/** All seven SKS fields, in PRD §8.8's order — used for `useWatch`/`DerivedField`, independent of the two grouped arrays above. */
const SKS_FIELD_KEYS = ['sksPsSendiri', 'sksPsLainPtSendiri', 'sksPtLain', 'sksPenelitian', 'sksPkm', 'sksManPtSendiri', 'sksManPtLain'] as const;

/**
 * A display-only mirror of `computeEwmpTotal` (`src/backend/lkps/compilers/helpers/compute-ewmp-total.ts`).
 * The import-boundary check (`pnpm check:conventions`) keeps a form component out of
 * `src/backend/lkps`, so "Total SKS" here is recomputed from the same seven watched fields rather
 * than imported — the backend helper stays the single source of truth for what is actually
 * validated (V-05/V-06) and compiled; this copy is only ever shown, never sent to the server.
 */
function computeDisplayTotal(values: (number | string | null | undefined)[]): number | null {
  let total = 0;
  let anyPresent = false;
  for (const value of values) {
    if (value === undefined || value === null || value === '') continue;
    const parsed = Number(value);
    if (Number.isNaN(parsed)) continue;
    anyPresent = true;
    total += parsed;
  }
  return anyPresent ? total : null;
}

export type EwmpFormProps = {
  open: boolean;
  /** `null` while adding a new row. */
  record: EwmpDetail | null;
  /** The active period's TS year id, so the picker only offers Dosen flagged DTPR at TS. */
  tsYearId: string;
  /** `true` for Kaprodi/Admin Prodi (`entries.manage_all`): they get the full picker. */
  canPickDosen: boolean;
  /** The signed-in DTPR's own Dosen, when `canPickDosen` is `false`; `null` otherwise. */
  fixedDosen: OwnDosenOption | null;
  /** Dosen ids that already have an EWMP row this TS year, excluded from the picker (PRD §8.8: one entry per Dosen per year) except this record's own. */
  excludeDosenIds: string[];
  initialBukti: FileRef[];
  isKaprodi: boolean;
  readOnly: boolean;
  returnedBy: string | null;
  returnedAt: Date | null;
  onClose: () => void;
  onSaved: () => void;
  onHistory?: () => void;
};

export function EwmpForm({
  open,
  record,
  tsYearId,
  canPickDosen,
  fixedDosen,
  excludeDosenIds,
  initialBukti,
  isKaprodi,
  readOnly,
  returnedBy,
  returnedAt,
  onClose,
  onSaved,
  onHistory,
}: EwmpFormProps) {
  const summaryRef = useRef<HTMLDivElement>(null);
  const isCreate = !record;
  const [bukti, setBukti] = useState<FileRef[]>(initialBukti);
  const [dosenOption, setDosenOption] = useState<PersonOption[]>(record ? [{ id: record.dosenId, name: record.dosenNama, code: record.dosenNidn }] : []);

  const form = useForm<EwmpFormValues>({
    // `raw: true` keeps the resolver's transformed type equal to the form's own input type, which
    // is what `useActionForm` expects, and sends the raw strings to the action — the server schema
    // is what turns a blank input into `null`.
    resolver: zodResolver(ewmpSchema, undefined, { raw: true }),
    defaultValues: {
      id: record?.id,
      rowVersion: record?.rowVersion,
      intent: 'draft',
      warningNotes: {},
      buktiFileIds: initialBukti.map((file) => file.id),
      dosenId: record?.dosenId ?? (canPickDosen ? '' : (fixedDosen?.id ?? '')),
      sksPsSendiri: record?.sksPsSendiri ?? '',
      sksPsLainPtSendiri: record?.sksPsLainPtSendiri ?? '',
      sksPtLain: record?.sksPtLain ?? '',
      sksPenelitian: record?.sksPenelitian ?? '',
      sksPkm: record?.sksPkm ?? '',
      sksManPtSendiri: record?.sksManPtSendiri ?? '',
      sksManPtLain: record?.sksManPtLain ?? '',
    },
  });

  const { submitWithIntent, isSubmitting, pendingIntent, violations, errorMessage, warningNotes, setWarningNote, highlightMissingNotes } = useActionForm({
    form,
    action: isCreate ? createEwmpAction : updateEwmpAction,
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
    form.setValue('dosenId', selected?.id ?? '', { shouldDirty: true, shouldValidate: true });
    if (!selected) return;

    const before = form.getValues('sksManPtSendiri');
    const result = await getSuggestedSksManajemenAction(selected.id);
    if (!result.ok || result.data === null) return;
    // PRD §8.8: pre-filled with the Dosen's Jabatan Struktural default (0 if none), still
    // editable afterward (V-07 only warns if the user later changes it by hand) — so a value the
    // user typed while this request was in flight wins over the suggestion. Without the check a
    // slow response silently overwrites what they had already entered.
    if (form.getValues('sksManPtSendiri') !== before) return;
    form.setValue('sksManPtSendiri', result.data, { shouldDirty: true, shouldValidate: true });
  }

  useEffect(() => {
    // A DTPR never "picks" a Dosen — they are fixed to themselves — so the same pre-fill that a
    // Kaprodi's `handleDosenChange` triggers on selection has to run once on mount instead, and
    // only for a brand-new row: an existing one keeps whatever the user already saved.
    if (canPickDosen || !isCreate || !fixedDosen) return;
    let cancelled = false;
    const before = form.getValues('sksManPtSendiri');
    void getSuggestedSksManajemenAction(fixedDosen.id).then((result) => {
      if (cancelled || !result.ok || result.data === null) return;
      // Same rule as `handleDosenChange`: never over an edit made while this was in flight.
      if (form.getValues('sksManPtSendiri') !== before) return;
      form.setValue('sksManPtSendiri', result.data);
    });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const errors = form.formState.errors;
  // `useWatch` rather than `form.watch()`: the React Compiler cannot memoize a component that
  // calls the function `useForm()` hands back (react-hooks/incompatible-library).
  const sksValues = useWatch({ control: form.control, name: SKS_FIELD_KEYS }) as (number | string | null | undefined)[];
  const totalSks = computeDisplayTotal(sksValues);

  const fieldAt = (key: (typeof SKS_FIELD_KEYS)[number]) => sksValues[SKS_FIELD_KEYS.indexOf(key)];

  function renderSksField(key: (typeof SKS_FIELD_KEYS)[number], label: string) {
    const value = fieldAt(key);
    return (
      <FormField key={key} id={key} label={label} error={errors[key]?.message}>
        <NumberInput value={typeof value === 'number' ? value : undefined} onChange={(next) => form.setValue(key, next ?? '', { shouldValidate: true, shouldDirty: true })} />
      </FormField>
    );
  }

  return (
    <>
      <EntitySheet
        open={open}
        onOpenChange={(next) => !next && onClose()}
        onBeforeClose={guard.requestClose}
        title={isCreate ? 'Tambah EWMP' : 'EWMP DTPR'}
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

          <p className="text-[13px] leading-[19px] text-muted-foreground">Isi rata-rata beban per semester pada tahun TS. * wajib diisi untuk diajukan</p>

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
                    const results = await searchDosenOptionsQuery(query, tsYearId);
                    return results.filter((dosen) => dosen.id === record?.dosenId || !excludeDosenIds.includes(dosen.id)).map((dosen) => ({ id: dosen.id, name: dosen.nama, code: dosen.nidn }));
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

            <div className="flex flex-col gap-1.5">
              <span className="text-[13px] font-semibold text-foreground">
                SKS Pengajaran Pada<span className="text-destructive"> *</span>
              </span>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">{PENGAJARAN_FIELDS.map((field) => renderSksField(field.key, field.label))}</div>
            </div>

            {renderSksField('sksPenelitian', 'SKS Penelitian')}
            {renderSksField('sksPkm', 'SKS Pengabdian kepada Masyarakat')}

            <div className="flex flex-col gap-1.5">
              <span className="text-[13px] font-semibold text-foreground">
                SKS Manajemen<span className="text-destructive"> *</span>
              </span>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                {MANAJEMEN_FIELDS.map((field) =>
                  field.key === 'sksManPtSendiri' ? (
                    <FormField key={field.key} id={field.key} label={field.label} error={errors[field.key]?.message} help="Diisi otomatis sesuai Jabatan Struktural; tetap dapat diubah.">
                      <NumberInput value={typeof fieldAt(field.key) === 'number' ? (fieldAt(field.key) as number) : undefined} onChange={(next) => form.setValue(field.key, next ?? '', { shouldValidate: true, shouldDirty: true })} />
                    </FormField>
                  ) : (
                    renderSksField(field.key, field.label)
                  ),
                )}
              </div>
            </div>

            <DerivedField label="Total SKS" value={totalSks === null ? '—' : totalSks} source="jumlah ketujuh kolom SKS di atas" />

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
