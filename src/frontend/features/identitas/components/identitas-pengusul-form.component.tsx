'use client';

import { useRef } from 'react';
import { useRouter } from 'next/navigation';
import type { z } from 'zod';
import { useForm, useWatch } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { identitasPengusulSchema } from '@shared/schemas/identitas/identitas-pengusul.schema';
import { jenisProgramValues } from '@shared/constants/jenis-program-values';
import { appRoutes } from '@shared/constants/app-routes';
import type { FileRef } from '@shared/types/file-ref.type';
import { saveIdentitasPengusulAction } from '@backend/features/identitas/actions/save-identitas-pengusul.action';
import type { IdentitasPengusulDetail } from '@backend/features/identitas/queries/get-identitas-pengusul.query';
import type { RefOptionPickerItem } from '@backend/features/master/queries/list-ref-options-for-form.query';
import type { EntryHistoryRow } from '@backend/features/audit/queries/get-entry-history.query';
import { useActionForm } from '../../../shared/hooks/use-action-form';
import { useUnsavedChangesGuard } from '../../../shared/hooks/use-unsaved-changes-guard';
import { FormField } from '../../../shared/components/form/form-field.component';
import { NumberInput } from '../../../shared/components/form/number-input.component';
import { RefSelect } from '../../../shared/components/form/ref-select.component';
import { Input } from '../../../shared/components/ui/input';
import { Textarea } from '../../../shared/components/ui/textarea';
import { Card, CardContent } from '../../../shared/components/ui/card';
import { Alert, AlertDescription } from '../../../shared/components/ui/alert';
import { EntryFormFooter } from '../../../shared/components/lkps/entry-form-footer.component';
import { ReturnNoteAlert } from '../../../shared/components/lkps/return-note-alert.component';
import { ValidationSummary } from '../../../shared/components/lkps/validation-summary.component';
import { HistoryDrawer } from '../../../shared/components/lkps/history-drawer.component';
import { ConfirmDialog } from '../../../shared/components/overlay/confirm-dialog.component';
import { PeriodAttachmentUploader } from '../../period/components/period-attachment-uploader.component';

/** `z.input`, not `z.infer`: every optional field carries `.default(null)` (library gotchas). */
type IdentitasPengusulFormValues = z.input<typeof identitasPengusulSchema>;

export type IdentitasPengusulFormProps = {
  record: IdentitasPengusulDetail | null;
  peringkatOptions: RefOptionPickerItem[];
  /** The three required SK files, which are period attachments rather than form fields (PRD §8.1). */
  attachments: { skPendirian: FileRef | null; skPembukaan: FileRef | null; skAkreditasi: FileRef | null };
  /** Kaprodi's submit lands on `verified`, so the primary button reads "Simpan & Verifikasi". */
  isKaprodi: boolean;
  /** Locked period: DESIGN §10 disables every input and leaves only "Tutup". */
  readOnly: boolean;
  /** Who returned the entry and when, from the audit trail; the row itself stores only the note. */
  returnedBy: string | null;
  returnedAt: Date | null;
  /** Non-null while `?riwayat=identitas_pengusul:<id>` addresses this record. */
  historyEntries: EntryHistoryRow[] | null;
};

export function IdentitasPengusulForm({
  record,
  peringkatOptions,
  attachments,
  isKaprodi,
  readOnly,
  returnedBy,
  returnedAt,
  historyEntries,
}: IdentitasPengusulFormProps) {
  const router = useRouter();
  const summaryRef = useRef<HTMLDivElement>(null);

  const form = useForm<IdentitasPengusulFormValues>({
    // `raw: true` keeps the resolver's transformed type equal to the form's own input type, which
    // is what `useActionForm` expects, and sends the raw strings to the action — the server schema
    // is what turns a blank input into `null`.
    resolver: zodResolver(identitasPengusulSchema, undefined, { raw: true }),
    defaultValues: {
      id: record?.id,
      rowVersion: record?.rowVersion,
      // The resolver reads `intent` from the form, so "Ajukan" has to set it before submitting or
      // the fields that are required only on submit would never be checked in the browser.
      intent: 'draft',
      warningNotes: {},
      perguruanTinggi: record?.perguruanTinggi ?? '',
      upps: record?.upps ?? '',
      jenisProgram: (record?.jenisProgram ?? '') as IdentitasPengusulFormValues['jenisProgram'],
      namaPs: record?.namaPs ?? '',
      alamat: record?.alamat ?? '',
      telepon: record?.telepon ?? '',
      email: record?.email ?? '',
      website: record?.website ?? '',
      skPtNomor: record?.skPtNomor ?? '',
      skPtTanggal: record?.skPtTanggal ?? '',
      skPtPejabat: record?.skPtPejabat ?? '',
      skPsNomor: record?.skPsNomor ?? '',
      skPsTanggal: record?.skPsTanggal ?? '',
      skPsPejabat: record?.skPsPejabat ?? '',
      tahunPertama: record?.tahunPertama ?? '',
      peringkatId: record?.peringkatId ?? '',
      skAkreditasiNomor: record?.skAkreditasiNomor ?? '',
    },
  });

  const { submitWithIntent, isSubmitting, pendingIntent, violations, errorMessage, warningNotes, setWarningNote, highlightMissingNotes } = useActionForm({
    form,
    action: saveIdentitasPengusulAction,
    successMessageFor: (intent) => (intent === 'draft' ? 'Tersimpan sebagai draf.' : isKaprodi ? 'Tersimpan dan terverifikasi.' : 'Diajukan ke Kaprodi.'),
    onSuccess: () => router.refresh(),
  });

  const guard = useUnsavedChangesGuard({ isDirty: form.formState.isDirty, onDiscard: () => form.reset() });

  function save(intent: 'draft' | 'submit') {
    form.setValue('intent', intent);
    void submitWithIntent(intent).then(() => summaryRef.current?.focus());
  }

  const errors = form.formState.errors;
  // `useWatch` rather than `form.watch()`: the React Compiler cannot memoize a component that
  // calls the function `useForm()` hands back (react-hooks/incompatible-library).
  const jenisProgram = useWatch({ control: form.control, name: 'jenisProgram' });
  const peringkatId = useWatch({ control: form.control, name: 'peringkatId' });
  const tahunPertama = useWatch({ control: form.control, name: 'tahunPertama' });

  return (
    <Card className="max-w-[960px]">
      <CardContent className="flex flex-col gap-6">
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

        {/* One disabled fieldset is what makes a locked period read-only for every control inside. */}
        <fieldset disabled={readOnly} className="flex flex-col gap-6">
          <section className="flex flex-col gap-4">
            <h2 className="text-[15px] font-semibold leading-[22px]">Data Program Studi</h2>
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              <FormField id="perguruanTinggi" label="Perguruan Tinggi" required error={errors.perguruanTinggi?.message}>
                <Input {...form.register('perguruanTinggi')} />
              </FormField>
              <FormField id="upps" label="Unit Pengelola Program Studi" required error={errors.upps?.message}>
                <Input {...form.register('upps')} />
              </FormField>
              <FormField id="jenisProgram" label="Jenis Program" required error={errors.jenisProgram?.message}>
                <RefSelect
                  value={jenisProgram}
                  onChange={(value) => form.setValue('jenisProgram', (value ?? '') as IdentitasPengusulFormValues['jenisProgram'], { shouldValidate: true })}
                  options={jenisProgramValues.map((value) => ({ id: value, label: value }))}
                />
              </FormField>
              <FormField id="namaPs" label="Nama Program Studi" required error={errors.namaPs?.message}>
                <Input {...form.register('namaPs')} />
              </FormField>
              <div className="md:col-span-2">
                <FormField id="alamat" label="Alamat" required error={errors.alamat?.message}>
                  <Textarea rows={3} {...form.register('alamat')} />
                </FormField>
              </div>
              <FormField id="telepon" label="Nomor Telepon" required error={errors.telepon?.message}>
                <Input {...form.register('telepon')} />
              </FormField>
              <FormField id="email" label="E-Mail" required error={errors.email?.message}>
                <Input type="email" {...form.register('email')} />
              </FormField>
              <FormField id="website" label="Website" required help="Contoh: https://si.atmajaya.ac.id" error={errors.website?.message}>
                <Input {...form.register('website')} />
              </FormField>
            </div>
          </section>

          <section className="flex flex-col gap-4 border-t border-border pt-6">
            <h2 className="text-[15px] font-semibold leading-[22px]">SK Pendirian PT</h2>
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              <FormField id="skPtNomor" label="Nomor SK Pendirian PT" required error={errors.skPtNomor?.message}>
                <Input {...form.register('skPtNomor')} />
              </FormField>
              <FormField id="skPtTanggal" label="Tanggal SK Pendirian PT" required error={errors.skPtTanggal?.message}>
                <Input type="date" {...form.register('skPtTanggal')} />
              </FormField>
              <div className="md:col-span-2">
                <FormField id="skPtPejabat" label="Pejabat Penandatangan SK Pendirian PT" required error={errors.skPtPejabat?.message}>
                  <Input {...form.register('skPtPejabat')} />
                </FormField>
              </div>
            </div>
            <PeriodAttachmentUploader kind="sk_pendirian" file={attachments.skPendirian} readOnly={readOnly} />
          </section>

          <section className="flex flex-col gap-4 border-t border-border pt-6">
            <h2 className="text-[15px] font-semibold leading-[22px]">SK Pembukaan PS</h2>
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              <FormField id="skPsNomor" label="Nomor SK Pembukaan PS" required error={errors.skPsNomor?.message}>
                <Input {...form.register('skPsNomor')} />
              </FormField>
              <FormField id="skPsTanggal" label="Tanggal SK Pembukaan PS" required error={errors.skPsTanggal?.message}>
                <Input type="date" {...form.register('skPsTanggal')} />
              </FormField>
              <div className="md:col-span-2">
                <FormField id="skPsPejabat" label="Pejabat Penandatangan SK Pembukaan PS" required error={errors.skPsPejabat?.message}>
                  <Input {...form.register('skPsPejabat')} />
                </FormField>
              </div>
            </div>
            <PeriodAttachmentUploader kind="sk_pembukaan" file={attachments.skPembukaan} readOnly={readOnly} />
          </section>

          <section className="flex flex-col gap-4 border-t border-border pt-6">
            <h2 className="text-[15px] font-semibold leading-[22px]">Akreditasi</h2>
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              <FormField id="tahunPertama" label="Tahun Pertama Kali Menerima Mahasiswa" required error={errors.tahunPertama?.message}>
                <NumberInput
                  value={typeof tahunPertama === 'number' ? tahunPertama : undefined}
                  onChange={(value) => form.setValue('tahunPertama', value ?? '', { shouldValidate: true })}
                />
              </FormField>
              <FormField id="peringkatId" label="Peringkat Terbaru Akreditasi PS" required error={errors.peringkatId?.message}>
                <RefSelect
                  value={peringkatId}
                  onChange={(value) => form.setValue('peringkatId', value ?? '', { shouldValidate: true })}
                  options={peringkatOptions.map((option) => ({ id: option.id, label: option.label }))}
                />
              </FormField>
              <div className="md:col-span-2">
                <FormField id="skAkreditasiNomor" label="Nomor SK BAN-PT / LAM" required error={errors.skAkreditasiNomor?.message}>
                  <Input {...form.register('skAkreditasiNomor')} />
                </FormField>
              </div>
            </div>
            <PeriodAttachmentUploader kind="sk_akreditasi" file={attachments.skAkreditasi} readOnly={readOnly} />
          </section>
        </fieldset>

        <ValidationSummary
          ref={summaryRef}
          violations={violations}
          warningNotes={warningNotes}
          onWarningNoteChange={setWarningNote}
          highlightMissingNotes={highlightMissingNotes}
          onFocusField={(field) => document.getElementById(field)?.focus()}
        />

        <div className="border-t border-border pt-4">
          <EntryFormFooter
            status={record?.status}
            isKaprodi={isKaprodi}
            readOnly={readOnly}
            isSavingDraft={isSubmitting && pendingIntent === 'draft'}
            isSubmitting={isSubmitting && pendingIntent === 'submit'}
            onCancel={() => guard.requestClose()}
            onSaveDraft={() => save('draft')}
            onSubmit={() => save('submit')}
            onHistory={record ? () => router.push(`${appRoutes.identitasPengusul}?riwayat=identitas_pengusul:${record.id}`) : undefined}
          />
        </div>

        <HistoryDrawer
          open={historyEntries !== null}
          onOpenChange={(open) => !open && router.push(appRoutes.identitasPengusul)}
          entries={historyEntries ?? []}
        />

        <ConfirmDialog
          open={guard.isPrompting}
          onOpenChange={(open) => !open && guard.keepEditing()}
          title="Buang perubahan yang belum disimpan?"
          description="Perubahan pada formulir ini akan hilang."
          confirmLabel="Buang"
          destructive
          onConfirm={guard.discard}
        />
      </CardContent>
    </Card>
  );
}
