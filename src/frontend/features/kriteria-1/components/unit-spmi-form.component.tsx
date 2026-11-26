'use client';

import { useRef, useState } from 'react';
import type { z } from 'zod';
import { useForm, useWatch } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { spmiUnitLevelValues } from '@shared/constants/spmi-unit-level-values';
import { unitSpmiSchema } from '@shared/schemas/kriteria-1/unit-spmi.schema';
import type { FileRef } from '@shared/types/file-ref.type';
import { createUnitSpmiAction } from '@backend/features/kriteria-1/actions/create-unit-spmi.action';
import { updateUnitSpmiAction } from '@backend/features/kriteria-1/actions/update-unit-spmi.action';
import type { UnitSpmiDetail } from '@backend/features/kriteria-1/queries/get-unit-spmi.query';
import { useActionForm } from '../../../shared/hooks/use-action-form';
import { useUnsavedChangesGuard } from '../../../shared/hooks/use-unsaved-changes-guard';
import { FormField } from '../../../shared/components/form/form-field.component';
import { NumberInput } from '../../../shared/components/form/number-input.component';
import { EvidenceUploader } from '../../../shared/components/form/evidence-uploader.component';
import { Input } from '../../../shared/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '../../../shared/components/ui/select';
import { Alert, AlertDescription } from '../../../shared/components/ui/alert';
import { EntitySheet } from '../../../shared/components/overlay/entity-sheet.component';
import { ConfirmDialog } from '../../../shared/components/overlay/confirm-dialog.component';
import { EntryFormFooter } from '../../../shared/components/lkps/entry-form-footer.component';
import { ReturnNoteAlert } from '../../../shared/components/lkps/return-note-alert.component';
import { ValidationSummary } from '../../../shared/components/lkps/validation-summary.component';

/** `z.input`, not `z.infer`: the nullable fields carry `.default()`. */
type UnitSpmiFormValues = z.input<typeof unitSpmiSchema>;

const NONE_VALUE = '__none__';

export type UnitSpmiEvidence = { dokumenSpmi: FileRef[]; buktiCertified: FileRef[]; laporanAudit: FileRef[] };

export type UnitSpmiFormProps = {
  open: boolean;
  /** `null` while adding a new row. */
  record: UnitSpmiDetail | null;
  initialEvidence: UnitSpmiEvidence;
  isKaprodi: boolean;
  readOnly: boolean;
  returnedBy: string | null;
  returnedAt: Date | null;
  onClose: () => void;
  onSaved: () => void;
  onHistory?: () => void;
};

export function UnitSpmiForm({ open, record, initialEvidence, isKaprodi, readOnly, returnedBy, returnedAt, onClose, onSaved, onHistory }: UnitSpmiFormProps) {
  const summaryRef = useRef<HTMLDivElement>(null);
  const isCreate = !record;
  const [dokumenSpmi, setDokumenSpmi] = useState<FileRef[]>(initialEvidence.dokumenSpmi);
  const [buktiCertified, setBuktiCertified] = useState<FileRef[]>(initialEvidence.buktiCertified);
  const [laporanAudit, setLaporanAudit] = useState<FileRef[]>(initialEvidence.laporanAudit);

  const form = useForm<UnitSpmiFormValues>({
    // `raw: true` keeps the resolver's transformed type equal to the form's own input type, which
    // is what `useActionForm` expects, and sends the raw strings to the action — the server schema
    // is what turns a blank input into `null`.
    resolver: zodResolver(unitSpmiSchema, undefined, { raw: true }),
    defaultValues: {
      id: record?.id,
      rowVersion: record?.rowVersion,
      intent: 'draft',
      warningNotes: {},
      level: (record?.level ?? '') as UnitSpmiFormValues['level'],
      levelCustom: record?.levelCustom ?? '',
      nama: record?.nama ?? '',
      jumlahAuditor: record?.jumlahAuditor ?? '',
      certified: record?.certified ?? '',
      nonCertified: record?.nonCertified ?? '',
      frekuensiPerTahun: record?.frekuensiPerTahun ?? '',
      dokumenSpmiFileIds: initialEvidence.dokumenSpmi.map((file) => file.id),
      buktiCertifiedFileIds: initialEvidence.buktiCertified.map((file) => file.id),
      laporanAuditFileIds: initialEvidence.laporanAudit.map((file) => file.id),
    },
  });

  const { submitWithIntent, isSubmitting, pendingIntent, violations, errorMessage, warningNotes, setWarningNote, highlightMissingNotes } = useActionForm({
    form,
    action: isCreate ? createUnitSpmiAction : updateUnitSpmiAction,
    successMessageFor: (intent) => (intent === 'draft' ? 'Tersimpan sebagai draf.' : isKaprodi ? 'Tersimpan dan terverifikasi.' : 'Diajukan ke Kaprodi.'),
    onSuccess: onSaved,
  });

  const guard = useUnsavedChangesGuard({ isDirty: form.formState.isDirty, onDiscard: onClose });

  function save(intent: 'draft' | 'submit') {
    form.setValue('dokumenSpmiFileIds', dokumenSpmi.map((file) => file.id));
    form.setValue('buktiCertifiedFileIds', buktiCertified.map((file) => file.id));
    form.setValue('laporanAuditFileIds', laporanAudit.map((file) => file.id));
    form.setValue('intent', intent);
    void submitWithIntent(intent).then(() => summaryRef.current?.focus());
  }

  const errors = form.formState.errors;
  // `useWatch` rather than `form.watch()`: the React Compiler cannot memoize a component that
  // calls the function `useForm()` hands back (react-hooks/incompatible-library).
  const level = useWatch({ control: form.control, name: 'level' });
  const jumlahAuditor = useWatch({ control: form.control, name: 'jumlahAuditor' });
  const certified = useWatch({ control: form.control, name: 'certified' });
  const nonCertified = useWatch({ control: form.control, name: 'nonCertified' });
  const frekuensiPerTahun = useWatch({ control: form.control, name: 'frekuensiPerTahun' });

  // PRD §8.10: "Bukti Certified Auditor" is required only once at least one auditor is certified.
  const buktiCertifiedRequired = typeof certified === 'number' && certified > 0;

  return (
    <>
      <EntitySheet
        open={open}
        onOpenChange={(next) => !next && onClose()}
        onBeforeClose={guard.requestClose}
        title={isCreate ? 'Tambah Unit SPMI' : 'Unit SPMI dan SDM'}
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
            <FormField id="level" label="Unit SPMI" required error={errors.level?.message}>
              <Select
                value={level || NONE_VALUE}
                onValueChange={(value) => form.setValue('level', value as UnitSpmiFormValues['level'], { shouldValidate: true, shouldDirty: true })}
              >
                <SelectTrigger id="level" className="w-full">
                  <SelectValue placeholder="Pilih…" />
                </SelectTrigger>
                <SelectContent>
                  {spmiUnitLevelValues.map((option) => (
                    <SelectItem key={option} value={option}>
                      {option}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </FormField>

            {level === 'Lainnya' ? (
              <FormField id="levelCustom" label="Unit SPMI (Lainnya)" required error={errors.levelCustom?.message}>
                <Input {...form.register('levelCustom')} />
              </FormField>
            ) : null}

            <FormField id="nama" label="Nama Unit SPMI" required error={errors.nama?.message}>
              <Input {...form.register('nama')} />
            </FormField>

            <FormField id="jumlahAuditor" label="Jumlah Auditor Mutu Internal" required error={errors.jumlahAuditor?.message}>
              <NumberInput
                value={typeof jumlahAuditor === 'number' ? jumlahAuditor : undefined}
                onChange={(value) => form.setValue('jumlahAuditor', value ?? '', { shouldValidate: true, shouldDirty: true })}
              />
            </FormField>

            <FormField id="certified" label="Certified" required error={errors.certified?.message}>
              <NumberInput value={typeof certified === 'number' ? certified : undefined} onChange={(value) => form.setValue('certified', value ?? '', { shouldValidate: true, shouldDirty: true })} />
            </FormField>

            <FormField id="nonCertified" label="Non Certified" required error={errors.nonCertified?.message}>
              <NumberInput
                value={typeof nonCertified === 'number' ? nonCertified : undefined}
                onChange={(value) => form.setValue('nonCertified', value ?? '', { shouldValidate: true, shouldDirty: true })}
              />
            </FormField>

            <FormField id="frekuensiPerTahun" label="Frekuensi audit/monev per tahun" required error={errors.frekuensiPerTahun?.message}>
              <NumberInput
                value={typeof frekuensiPerTahun === 'number' ? frekuensiPerTahun : undefined}
                onChange={(value) => form.setValue('frekuensiPerTahun', value ?? '', { shouldValidate: true, shouldDirty: true })}
              />
            </FormField>

            <EvidenceUploader value={dokumenSpmi} onChange={setDokumenSpmi} required label="Dokumen SPMI" readOnly={readOnly} />
            <EvidenceUploader value={buktiCertified} onChange={setBuktiCertified} required={buktiCertifiedRequired} label="Bukti Certified Auditor" readOnly={readOnly} />
            <EvidenceUploader value={laporanAudit} onChange={setLaporanAudit} required label="Laporan Audit" readOnly={readOnly} />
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
