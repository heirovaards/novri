'use client';

import { useRef, useState } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import type { z } from 'zod';
import { useForm, useWatch } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { cn } from 'cn';
import { kepuasanPenggunaSchema } from '@shared/schemas/kriteria-2/kepuasan-pengguna.schema';
import { kemampuanLulusanOptions } from '@shared/constants/kemampuan-lulusan-options';
import { formatNumberId } from '@shared/format/format-number-id';
import type { FileRef } from '@shared/types/file-ref.type';
import { saveKepuasanPenggunaAction } from '@backend/features/kriteria-2/actions/save-kepuasan-pengguna.action';
import type { KepuasanPenggunaDetail } from '@backend/features/kriteria-2/queries/get-kepuasan-pengguna.query';
import type { EntryHistoryRow } from '@backend/features/audit/queries/get-entry-history.query';
import { useActionForm } from '../../../shared/hooks/use-action-form';
import { useUnsavedChangesGuard } from '../../../shared/hooks/use-unsaved-changes-guard';
import { FormField } from '../../../shared/components/form/form-field.component';
import { NumberInput } from '../../../shared/components/form/number-input.component';
import { EvidenceUploader } from '../../../shared/components/form/evidence-uploader.component';
import { Textarea } from '../../../shared/components/ui/textarea';
import { Card, CardContent, CardHeader, CardTitle } from '../../../shared/components/ui/card';
import { Alert, AlertDescription } from '../../../shared/components/ui/alert';
import { StatusBadge } from '../../../shared/components/lkps/status-badge.component';
import { EntryFormFooter } from '../../../shared/components/lkps/entry-form-footer.component';
import { ReturnNoteAlert } from '../../../shared/components/lkps/return-note-alert.component';
import { ValidationSummary } from '../../../shared/components/lkps/validation-summary.component';
import { HistoryDrawer } from '../../../shared/components/lkps/history-drawer.component';
import { ConfirmDialog } from '../../../shared/components/overlay/confirm-dialog.component';

/** `z.input`, not `z.infer`: every nullable field carries `.default(null)` (library gotchas). */
type KepuasanPenggunaFormValues = z.input<typeof kepuasanPenggunaSchema>;

const PCT_FIELDS = [
  { key: 'pctSangatBaik', label: 'Sangat Baik' },
  { key: 'pctBaik', label: 'Baik' },
  { key: 'pctCukup', label: 'Cukup' },
  { key: 'pctKurang', label: 'Kurang' },
] as const;

const SUM_TOLERANCE = 0.5; // matches V-15 (PRD §10, §8.18)

function emptyItem() {
  return { pctSangatBaik: '' as const, pctBaik: '' as const, pctCukup: '' as const, pctKurang: '' as const, rencanaTindakLanjut: '' };
}

export type KepuasanPenggunaFormProps = {
  record: KepuasanPenggunaDetail | null;
  bukti: FileRef[];
  isKaprodi: boolean;
  readOnly: boolean;
  returnedBy: string | null;
  returnedAt: Date | null;
  historyEntries: EntryHistoryRow[] | null;
};

/**
 * Tabel 2.B.6's one form card (DESIGN §7.5, max 960px): "Jumlah pengguna lulusan sebagai
 * responden" above a compact grid of the seven fixed `kemampuanLulusanOptions` rows, each with
 * its four percentage inputs, a live row sum that turns danger when it strays from 100 by more
 * than V-15's own ±0.5 tolerance, and that row's Rencana Tindak Lanjut. No `YearCardList`: unlike
 * `DataMahasiswaForm`, TS is the only year this table ever has.
 */
export function KepuasanPenggunaForm({ record, bukti: initialBukti, isKaprodi, readOnly, returnedBy, returnedAt, historyEntries }: KepuasanPenggunaFormProps) {
  const router = useRouter();
  const pathname = usePathname();
  const summaryRef = useRef<HTMLDivElement>(null);
  const [bukti, setBukti] = useState<FileRef[]>(initialBukti);

  const form = useForm<KepuasanPenggunaFormValues>({
    // `raw: true` keeps the resolver's transformed type equal to the form's own input type, which
    // is what `useActionForm` expects, and sends the raw strings to the action — the server schema
    // is what turns a blank input into `null`.
    resolver: zodResolver(kepuasanPenggunaSchema, undefined, { raw: true }),
    defaultValues: {
      id: record?.id,
      rowVersion: record?.rowVersion,
      intent: 'draft',
      warningNotes: {},
      buktiFileIds: initialBukti.map((file) => file.id),
      jumlahResponden: record?.jumlahResponden ?? '',
      items: record
        ? record.items.map((item) => ({
            pctSangatBaik: item.pctSangatBaik ?? '',
            pctBaik: item.pctBaik ?? '',
            pctCukup: item.pctCukup ?? '',
            pctKurang: item.pctKurang ?? '',
            rencanaTindakLanjut: item.rencanaTindakLanjut ?? '',
          }))
        : Array.from({ length: kemampuanLulusanOptions.length }, emptyItem),
    },
  });

  const { submitWithIntent, isSubmitting, pendingIntent, violations, errorMessage, warningNotes, setWarningNote, highlightMissingNotes } = useActionForm({
    form,
    action: saveKepuasanPenggunaAction,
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
  // `z.input`'s `items` is optional (it carries `.default()`), though `defaultValues` always
  // supplies all seven rows — the fallback here is for the type only, never hit at runtime.
  const items = useWatch({ control: form.control, name: 'items' }) ?? [];
  const jumlahResponden = useWatch({ control: form.control, name: 'jumlahResponden' });

  function rowSum(index: number): number {
    const row = items[index];
    return PCT_FIELDS.reduce((total, { key }) => {
      const value = row?.[key];
      return total + (typeof value === 'number' ? value : 0);
    }, 0);
  }

  return (
    <Card className="max-w-[960px]">
      <CardHeader className="flex flex-row items-center justify-between gap-2 border-b pb-6">
        <CardTitle>Kepuasan Pengguna Lulusan</CardTitle>
        {record ? <StatusBadge status={record.status} /> : null}
      </CardHeader>
      <CardContent className="flex flex-col gap-6">
        {record?.returnNote && returnedBy && returnedAt ? <ReturnNoteAlert returnedBy={returnedBy} returnedAt={returnedAt} note={record.returnNote} /> : null}
        {errorMessage ? (
          <Alert variant="danger">
            <AlertDescription>{errorMessage}</AlertDescription>
          </Alert>
        ) : null}

        <p className="text-[13px] leading-[19px] text-muted-foreground">* wajib diisi untuk diajukan</p>

        <fieldset disabled={readOnly} className="flex flex-col gap-6">
          <FormField id="jumlahResponden" label="Jumlah pengguna lulusan sebagai responden" required error={errors.jumlahResponden?.message}>
            <NumberInput
              value={typeof jumlahResponden === 'number' ? jumlahResponden : undefined}
              onChange={(next) => form.setValue('jumlahResponden', next ?? '', { shouldValidate: true, shouldDirty: true })}
            />
          </FormField>

          <div className="flex flex-col gap-4">
            {kemampuanLulusanOptions.map((kemampuan, index) => {
              const sum = rowSum(index);
              const sumOk = Math.abs(sum - 100) <= SUM_TOLERANCE;
              const itemErrors = errors.items?.[index];

              return (
                <div key={kemampuan} className="flex flex-col gap-3 rounded-md border border-border p-4">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-[14px] font-semibold leading-[20px]">{kemampuan}</h3>
                    <span className={cn('text-[13px] font-medium tabular-nums', sumOk ? 'text-muted-foreground' : 'text-danger')}>Jumlah: {formatNumberId(sum)}%</span>
                  </div>

                  <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
                    {PCT_FIELDS.map(({ key, label }) => {
                      const fieldId = `items.${index}.${key}`;
                      const value = items[index]?.[key];
                      return (
                        <FormField key={fieldId} id={fieldId} label={label} required error={itemErrors?.[key]?.message}>
                          <NumberInput
                            value={typeof value === 'number' ? value : undefined}
                            onChange={(next) => form.setValue(`items.${index}.${key}`, next ?? '', { shouldValidate: true, shouldDirty: true })}
                          />
                        </FormField>
                      );
                    })}
                  </div>

                  <FormField id={`items.${index}.rencanaTindakLanjut`} label="Rencana Tindak Lanjut oleh UPPS/PS" required error={itemErrors?.rencanaTindakLanjut?.message}>
                    <Textarea
                      value={items[index]?.rencanaTindakLanjut ?? ''}
                      onChange={(event) => form.setValue(`items.${index}.rencanaTindakLanjut`, event.target.value, { shouldDirty: true })}
                    />
                  </FormField>
                </div>
              );
            })}
          </div>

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
            onHistory={record ? () => router.push(`${pathname}?riwayat=kepuasan_survey:${record.id}`) : undefined}
          />
        </div>

        <HistoryDrawer open={historyEntries !== null} onOpenChange={(open) => !open && router.push(pathname)} entries={historyEntries ?? []} />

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
