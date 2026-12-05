'use client';

import { useEffect, useRef, useState } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import type { z } from 'zod';
import { useForm, useWatch } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { dataLulusanSchema } from '@shared/schemas/kriteria-2/data-lulusan.schema';
import type { FileRef } from '@shared/types/file-ref.type';
import { formatNumberId } from '@shared/format/format-number-id';
import { saveDataLulusanAction } from '@backend/features/kriteria-2/actions/save-data-lulusan.action';
import type { DataLulusanEntry, DataLulusanYearCard } from '@backend/features/kriteria-2/queries/list-data-lulusan.query';
import type { EntryHistoryRow } from '@backend/features/audit/queries/get-entry-history.query';
import { useActionForm } from '../../../shared/hooks/use-action-form';
import { useUnsavedChangesGuard } from '../../../shared/hooks/use-unsaved-changes-guard';
import { FormField } from '../../../shared/components/form/form-field.component';
import { NumberInput } from '../../../shared/components/form/number-input.component';
import { EvidenceUploader } from '../../../shared/components/form/evidence-uploader.component';
import { Card, CardContent, CardHeader, CardTitle } from '../../../shared/components/ui/card';
import { Alert, AlertDescription } from '../../../shared/components/ui/alert';
import { YearCardList } from '../../../shared/components/lkps/year-card-list.component';
import type { YearCard } from '../../../shared/components/lkps/year-card-list.component';
import { EntryFormFooter } from '../../../shared/components/lkps/entry-form-footer.component';
import { ReturnNoteAlert } from '../../../shared/components/lkps/return-note-alert.component';
import { ValidationSummary } from '../../../shared/components/lkps/validation-summary.component';
import { HistoryDrawer } from '../../../shared/components/lkps/history-drawer.component';
import { ConfirmDialog } from '../../../shared/components/overlay/confirm-dialog.component';

/** `z.input`, not `z.infer`: every nullable count/decimal carries `.default(null)`. */
type DataLulusanFormValues = z.input<typeof dataLulusanSchema>;

type FieldKey = Exclude<keyof DataLulusanEntry, 'id' | 'academicYearId' | 'status' | 'rowVersion' | 'returnNote'>;

/** PRD §8.17's "Masa Tunggu (Tabel 2.B.4)" section. */
const MASA_TUNGGU_KEYS = ['jumlahLulusan', 'jumlahTerlacak', 'rataTungguBulan'] as const;
/** PRD §8.17's "Bidang Kerja (Tabel 2.B.5)" section. */
const BIDANG_KERJA_KEYS = ['infokom', 'nonInfokom', 'multinasional', 'nasional', 'wirausaha'] as const;

const ALL_FIELD_KEYS = [...MASA_TUNGGU_KEYS, ...BIDANG_KERJA_KEYS] as const satisfies readonly FieldKey[];

const FIELD_LABELS: Record<FieldKey, string> = {
  jumlahLulusan: 'Jumlah Lulusan',
  jumlahTerlacak: 'Jumlah Lulusan yang Terlacak',
  rataTungguBulan: 'Rata-rata Waktu Tunggu (Bulan)',
  infokom: 'Profesi Kerja Bidang Infokom',
  nonInfokom: 'Profesi Kerja Bidang NON Infokom',
  multinasional: 'Lingkup: Multinasional/Internasional',
  nasional: 'Lingkup: Nasional',
  wirausaha: 'Lingkup: Wirausaha',
};

function formatMetric(value: number | null): string {
  return value === null ? '—' : formatNumberId(value);
}

export type DataLulusanFormProps = {
  cards: DataLulusanYearCard[];
  selectedYearId: string;
  /** The selected year's own evidence files only — switching years re-fetches on the server. */
  bukti: FileRef[];
  isKaprodi: boolean;
  readOnly: boolean;
  returnedBy: string | null;
  returnedAt: Date | null;
  historyEntries: EntryHistoryRow[] | null;
};

/**
 * The one `'use client'` wrapper for this screen (TRD §7.6 lists only this component for
 * 2.B.4/2.B.5, no separate panel): DESIGN §7.4's two-column type-Y layout, left `YearCardList`,
 * right the selected year's form. Selecting another year with unsaved edits triggers the
 * unsaved-changes guard (DESIGN §7.4) — `isDirty` is lifted from the per-year form below via
 * `onDirtyChange`, since the `useForm` instance lives there and remounts (by `key`) once a switch
 * is confirmed. Modelled on `DataMahasiswaForm`.
 */
export function DataLulusanForm({ cards, selectedYearId, bukti, isKaprodi, readOnly, returnedBy, returnedAt, historyEntries }: DataLulusanFormProps) {
  const router = useRouter();
  const pathname = usePathname();
  const [isDirty, setIsDirty] = useState(false);
  const [pendingYearId, setPendingYearId] = useState<string | null>(null);

  const selectedCard = cards.find((card) => card.year.id === selectedYearId) ?? null;

  function goToYear(yearId: string) {
    router.push(`${pathname}?tahun=${yearId}`);
  }

  function selectYear(yearId: string) {
    if (yearId === selectedYearId) return;
    if (isDirty) {
      setPendingYearId(yearId);
      return;
    }
    goToYear(yearId);
  }

  return (
    <div className="flex flex-col gap-4 lg:flex-row">
      <div className="w-full shrink-0 lg:w-[320px]">
        <Card>
          <CardHeader>
            <CardTitle>Data per Tahun Lulus</CardTitle>
          </CardHeader>
          <CardContent>
            <YearCardList
              cards={cards.map(({ year, entry }): YearCard => ({
                year,
                status: entry?.status,
                metrics: entry
                  ? [
                      { label: 'Jumlah Lulusan', value: formatMetric(entry.jumlahLulusan) },
                      { label: 'Terlacak', value: formatMetric(entry.jumlahTerlacak) },
                      { label: 'Waktu Tunggu', value: entry.rataTungguBulan === null ? '—' : `${formatNumberId(entry.rataTungguBulan)} bln` },
                    ]
                  : undefined,
              }))}
              selectedYearId={selectedYearId}
              onSelect={selectYear}
            />
          </CardContent>
        </Card>
      </div>

      <div className="flex-1">
        {selectedCard ? (
          <YearForm
            key={selectedCard.year.id}
            card={selectedCard}
            bukti={bukti}
            isKaprodi={isKaprodi}
            readOnly={readOnly}
            returnedBy={returnedBy}
            returnedAt={returnedAt}
            historyEntries={historyEntries}
            onDirtyChange={setIsDirty}
            onSaved={() => router.refresh()}
            onHistory={() => router.push(`${pathname}?tahun=${selectedYearId}&riwayat=lulusan:${selectedCard.entry?.id}`)}
            onHistoryClose={() => router.push(`${pathname}?tahun=${selectedYearId}`)}
          />
        ) : null}
      </div>

      <ConfirmDialog
        open={pendingYearId !== null}
        onOpenChange={(open) => !open && setPendingYearId(null)}
        title="Buang perubahan yang belum disimpan?"
        description="Perubahan pada formulir tahun ini akan hilang."
        confirmLabel="Buang"
        destructive
        onConfirm={() => {
          if (pendingYearId) goToYear(pendingYearId);
          setPendingYearId(null);
        }}
      />
    </div>
  );
}

function YearForm({
  card,
  bukti: initialBukti,
  isKaprodi,
  readOnly,
  returnedBy,
  returnedAt,
  historyEntries,
  onDirtyChange,
  onSaved,
  onHistory,
  onHistoryClose,
}: {
  card: DataLulusanYearCard;
  bukti: FileRef[];
  isKaprodi: boolean;
  readOnly: boolean;
  returnedBy: string | null;
  returnedAt: Date | null;
  historyEntries: EntryHistoryRow[] | null;
  onDirtyChange: (dirty: boolean) => void;
  onSaved: () => void;
  onHistory: () => void;
  onHistoryClose: () => void;
}) {
  const summaryRef = useRef<HTMLDivElement>(null);
  const { year, entry } = card;
  const [bukti, setBukti] = useState<FileRef[]>(initialBukti);

  const form = useForm<DataLulusanFormValues>({
    // `raw: true` keeps the resolver's transformed type equal to the form's own input type, which
    // is what `useActionForm` expects, and sends the raw strings to the action — the server schema
    // is what turns a blank input into `null`.
    resolver: zodResolver(dataLulusanSchema, undefined, { raw: true }),
    defaultValues: {
      id: entry?.id,
      rowVersion: entry?.rowVersion,
      intent: 'draft',
      warningNotes: {},
      buktiFileIds: initialBukti.map((file) => file.id),
      academicYearId: year.id,
      jumlahLulusan: entry?.jumlahLulusan ?? '',
      jumlahTerlacak: entry?.jumlahTerlacak ?? '',
      rataTungguBulan: entry?.rataTungguBulan ?? '',
      infokom: entry?.infokom ?? '',
      nonInfokom: entry?.nonInfokom ?? '',
      multinasional: entry?.multinasional ?? '',
      nasional: entry?.nasional ?? '',
      wirausaha: entry?.wirausaha ?? '',
    },
  });

  const { submitWithIntent, isSubmitting, pendingIntent, violations, errorMessage, warningNotes, setWarningNote, highlightMissingNotes } = useActionForm({
    form,
    action: saveDataLulusanAction,
    successMessageFor: (intent) => (intent === 'draft' ? 'Tersimpan sebagai draf.' : isKaprodi ? 'Tersimpan dan terverifikasi.' : 'Diajukan ke Kaprodi.'),
    onSuccess: onSaved,
  });

  useEffect(() => {
    onDirtyChange(form.formState.isDirty);
  }, [form.formState.isDirty, onDirtyChange]);

  const guard = useUnsavedChangesGuard({ isDirty: form.formState.isDirty, onDiscard: () => form.reset() });

  function save(intent: 'draft' | 'submit') {
    form.setValue(
      'buktiFileIds',
      bukti.map((file) => file.id),
    );
    form.setValue('intent', intent);
    void submitWithIntent(intent).then(() => summaryRef.current?.focus());
  }

  const errors = form.formState.errors;
  // `useWatch` rather than `form.watch()`: the React Compiler cannot memoize a component that
  // calls the function `useForm()` hands back (react-hooks/incompatible-library).
  const fieldValues = useWatch({ control: form.control, name: ALL_FIELD_KEYS }) as (number | string | null | undefined)[];
  const fieldAt = (key: FieldKey) => fieldValues[ALL_FIELD_KEYS.indexOf(key)];

  function renderField(key: FieldKey) {
    const value = fieldAt(key);
    return (
      <FormField key={key} id={key} label={FIELD_LABELS[key]} required error={errors[key]?.message}>
        <NumberInput value={typeof value === 'number' ? value : undefined} onChange={(next) => form.setValue(key, next ?? '', { shouldValidate: true, shouldDirty: true })} />
      </FormField>
    );
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>
          Data Lulusan — {year.label} ({year.startYear}/{year.startYear + 1})
        </CardTitle>
      </CardHeader>
      <CardContent className="flex flex-col gap-6">
        {entry?.returnNote && returnedBy && returnedAt ? <ReturnNoteAlert returnedBy={returnedBy} returnedAt={returnedAt} note={entry.returnNote} /> : null}
        {errorMessage ? (
          <Alert variant="danger">
            <AlertDescription>{errorMessage}</AlertDescription>
          </Alert>
        ) : null}

        <p className="text-[13px] leading-[19px] text-muted-foreground">* wajib diisi untuk diajukan</p>

        <fieldset disabled={readOnly} className="flex flex-col gap-4">
          <h2 className="text-[15px] font-semibold leading-[22px]">Masa Tunggu (Tabel 2.B.4)</h2>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">{MASA_TUNGGU_KEYS.map((key) => renderField(key))}</div>
        </fieldset>

        <fieldset disabled={readOnly} className="flex flex-col gap-4 border-t border-border pt-6">
          <h2 className="text-[15px] font-semibold leading-[22px]">Bidang Kerja (Tabel 2.B.5)</h2>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">{BIDANG_KERJA_KEYS.map((key) => renderField(key))}</div>
        </fieldset>

        <fieldset disabled={readOnly}>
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
            status={entry?.status}
            isKaprodi={isKaprodi}
            readOnly={readOnly}
            isSavingDraft={isSubmitting && pendingIntent === 'draft'}
            isSubmitting={isSubmitting && pendingIntent === 'submit'}
            onCancel={() => guard.requestClose()}
            onSaveDraft={() => save('draft')}
            onSubmit={() => save('submit')}
            onHistory={entry ? onHistory : undefined}
          />
        </div>

        <HistoryDrawer open={historyEntries !== null} onOpenChange={(open) => !open && onHistoryClose()} entries={historyEntries ?? []} />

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
