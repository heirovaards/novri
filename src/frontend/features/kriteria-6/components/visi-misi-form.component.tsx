'use client';

import { useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import type { z } from 'zod';
import { useForm, useWatch } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { visiMisiSchema } from '@shared/schemas/kriteria-6/visi-misi.schema';
import type { FileRef } from '@shared/types/file-ref.type';
import { saveVisiMisiAction } from '@backend/features/kriteria-6/actions/save-visi-misi.action';
import type { VisiMisiDetail } from '@backend/features/kriteria-6/queries/get-visi-misi.query';
import type { EntryHistoryRow } from '@backend/features/audit/queries/get-entry-history.query';
import { useActionForm } from '../../../shared/hooks/use-action-form';
import { useUnsavedChangesGuard } from '../../../shared/hooks/use-unsaved-changes-guard';
import { FormField } from '../../../shared/components/form/form-field.component';
import { Textarea } from '../../../shared/components/ui/textarea';
import { EvidenceUploader } from '../../../shared/components/form/evidence-uploader.component';
import { Card, CardContent } from '../../../shared/components/ui/card';
import { Alert, AlertDescription } from '../../../shared/components/ui/alert';
import { EntryFormFooter } from '../../../shared/components/lkps/entry-form-footer.component';
import { ReturnNoteAlert } from '../../../shared/components/lkps/return-note-alert.component';
import { ValidationSummary } from '../../../shared/components/lkps/validation-summary.component';
import { HistoryDrawer } from '../../../shared/components/lkps/history-drawer.component';
import { ConfirmDialog } from '../../../shared/components/overlay/confirm-dialog.component';

/** `z.input`, not `z.infer`: every nullable field carries `.default(null)`. */
type VisiMisiFormValues = z.input<typeof visiMisiSchema>;

const FIELDS = [
  { key: 'visiPt', label: 'Visi PT' },
  { key: 'visiUpps', label: 'Visi UPPS' },
  { key: 'visiKeilmuanPs', label: 'Visi Keilmuan PS' },
  { key: 'misiPt', label: 'Misi PT' },
  { key: 'misiUpps', label: 'Misi UPPS' },
] as const satisfies readonly { key: keyof VisiMisiFormValues; label: string }[];

export type VisiMisiFormProps = {
  record: VisiMisiDetail | null;
  isKaprodi: boolean;
  readOnly: boolean;
  returnedBy: string | null;
  returnedAt: Date | null;
  /** Non-null while `?riwayat=visi_misi:<id>` addresses this record. */
  historyEntries: EntryHistoryRow[] | null;
};

/**
 * The one-record screen for Tabel 6 (PRD §8.34, DESIGN §7.5: a single form card, no sheet, no
 * list — the phase file's own "§7.4" citation is a slip, §7.4 covers type-Y year records). Five
 * plain textareas with a character count each; line breaks are preserved as typed and need no
 * special handling on save — `OfficialTable`'s own cell rendering already applies
 * `whitespace-pre-line` to every cell.
 */
export function VisiMisiForm({ record, isKaprodi, readOnly, returnedBy, returnedAt, historyEntries }: VisiMisiFormProps) {
  const router = useRouter();
  const summaryRef = useRef<HTMLDivElement>(null);
  const [bukti, setBukti] = useState<FileRef[]>(record?.buktiFiles ?? []);

  const form = useForm<VisiMisiFormValues>({
    // `raw: true` keeps the resolver's transformed type equal to the form's own input type, which
    // is what `useActionForm` expects, and sends the raw strings to the action — the server schema
    // is what turns a blank input into `null`.
    resolver: zodResolver(visiMisiSchema, undefined, { raw: true }),
    defaultValues: {
      id: record?.id,
      rowVersion: record?.rowVersion,
      intent: 'draft',
      warningNotes: {},
      buktiFileIds: (record?.buktiFiles ?? []).map((file) => file.id),
      visiPt: record?.visiPt ?? '',
      visiUpps: record?.visiUpps ?? '',
      visiKeilmuanPs: record?.visiKeilmuanPs ?? '',
      misiPt: record?.misiPt ?? '',
      misiUpps: record?.misiUpps ?? '',
    },
  });

  const { submitWithIntent, isSubmitting, pendingIntent, violations, errorMessage, warningNotes, setWarningNote, highlightMissingNotes } = useActionForm({
    form,
    action: saveVisiMisiAction,
    successMessageFor: (intent) => (intent === 'draft' ? 'Tersimpan sebagai draf.' : isKaprodi ? 'Tersimpan dan terverifikasi.' : 'Diajukan ke Kaprodi.'),
    onSuccess: () => router.refresh(),
  });

  const guard = useUnsavedChangesGuard({ isDirty: form.formState.isDirty, onDiscard: () => form.reset() });

  function save(intent: 'draft' | 'submit') {
    form.setValue('buktiFileIds', bukti.map((file) => file.id));
    form.setValue('intent', intent);
    void submitWithIntent(intent).then(() => summaryRef.current?.focus());
  }

  const errors = form.formState.errors;
  // `useWatch` rather than `form.watch()`: the React Compiler cannot memoize a component that
  // calls the function `useForm()` hands back (react-hooks/incompatible-library).
  const values = useWatch({ control: form.control });

  return (
    <Card className="max-w-[960px]">
      <CardContent className="flex flex-col gap-6">
        {record?.returnNote && returnedBy && returnedAt ? <ReturnNoteAlert returnedBy={returnedBy} returnedAt={returnedAt} note={record.returnNote} /> : null}
        {errorMessage ? (
          <Alert variant="danger">
            <AlertDescription>{errorMessage}</AlertDescription>
          </Alert>
        ) : null}

        <p className="text-[13px] leading-[19px] text-muted-foreground">* wajib diisi untuk diajukan</p>

        {/* One disabled fieldset is what makes a locked period read-only for every control inside. */}
        <fieldset disabled={readOnly} className="flex flex-col gap-4">
          {FIELDS.map(({ key, label }) => {
            const value = (values[key] as string | undefined) ?? '';
            return (
              <div key={key} className="flex flex-col gap-1.5">
                <FormField id={key} label={label} required error={errors[key]?.message}>
                  <Textarea rows={4} {...form.register(key)} />
                </FormField>
                <p className="text-[13px] leading-[19px] text-muted-foreground">{value.length} karakter</p>
              </div>
            );
          })}

          <EvidenceUploader value={bukti} onChange={setBukti} readOnly={readOnly} />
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
            onHistory={record ? () => router.push(`/kriteria-6/visi-misi?riwayat=visi_misi:${record.id}`) : undefined}
          />
        </div>

        <HistoryDrawer open={historyEntries !== null} onOpenChange={(open) => !open && router.push('/kriteria-6/visi-misi')} entries={historyEntries ?? []} />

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
