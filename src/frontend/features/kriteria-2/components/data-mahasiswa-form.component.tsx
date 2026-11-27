'use client';

import { useEffect, useRef, useState } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import type { z } from 'zod';
import { useForm, useWatch } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { dataMahasiswaSchema } from '@shared/schemas/kriteria-2/data-mahasiswa.schema';
import type { FileRef } from '@shared/types/file-ref.type';
import { formatNumberId } from '@shared/format/format-number-id';
import { saveDataMahasiswaAction } from '@backend/features/kriteria-2/actions/save-data-mahasiswa.action';
import type { DataMahasiswaEntry, DataMahasiswaYearCard } from '@backend/features/kriteria-2/queries/list-data-mahasiswa.query';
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
import { DerivedField } from '../../../shared/components/lkps/derived-field.component';
import { EntryFormFooter } from '../../../shared/components/lkps/entry-form-footer.component';
import { ReturnNoteAlert } from '../../../shared/components/lkps/return-note-alert.component';
import { ValidationSummary } from '../../../shared/components/lkps/validation-summary.component';
import { HistoryDrawer } from '../../../shared/components/lkps/history-drawer.component';
import { ConfirmDialog } from '../../../shared/components/overlay/confirm-dialog.component';

/** `z.input`, not `z.infer`: every nullable count carries `.default(null)`. */
type DataMahasiswaFormValues = z.input<typeof dataMahasiswaSchema>;

type CountKey = Exclude<keyof DataMahasiswaEntry, 'id' | 'academicYearId' | 'status' | 'rowVersion' | 'returnNote'>;

/** PRD §8.11's "Jumlah Mahasiswa Baru" group: Reguler then RPL, each Diterima/Afirmasi/Kebutuhan Khusus. */
const BARU_REG_KEYS = ['baruRegDiterima', 'baruRegAfirmasi', 'baruRegKk'] as const;
const BARU_RPL_KEYS = ['baruRplDiterima', 'baruRplAfirmasi', 'baruRplKk'] as const;
/** PRD §8.11's "Jumlah Mahasiswa Aktif" group, same Reguler/RPL × Diterima/Afirmasi/Kebutuhan Khusus shape. */
const AKTIF_REG_KEYS = ['aktifRegDiterima', 'aktifRegAfirmasi', 'aktifRegKk'] as const;
const AKTIF_RPL_KEYS = ['aktifRplDiterima', 'aktifRplAfirmasi', 'aktifRplKk'] as const;

/** All sixteen counts, in PRD §8.11's order — one `useWatch` call, independent of the grouped arrays above. */
const ALL_COUNT_KEYS = [
  'dayaTampung',
  'pendaftar',
  'pendaftarAfirmasi',
  'pendaftarKk',
  ...BARU_REG_KEYS,
  ...BARU_RPL_KEYS,
  ...AKTIF_REG_KEYS,
  ...AKTIF_RPL_KEYS,
] as const satisfies readonly CountKey[];

const COUNT_LABELS: Record<CountKey, string> = {
  dayaTampung: 'Daya Tampung',
  pendaftar: 'Pendaftar',
  pendaftarAfirmasi: 'Pendaftar Afirmasi',
  pendaftarKk: 'Pendaftar Kebutuhan Khusus',
  baruRegDiterima: 'Diterima',
  baruRegAfirmasi: 'Afirmasi',
  baruRegKk: 'Kebutuhan Khusus',
  baruRplDiterima: 'Diterima',
  baruRplAfirmasi: 'Afirmasi',
  baruRplKk: 'Kebutuhan Khusus',
  aktifRegDiterima: 'Diterima',
  aktifRegAfirmasi: 'Afirmasi',
  aktifRegKk: 'Kebutuhan Khusus',
  aktifRplDiterima: 'Diterima',
  aktifRplAfirmasi: 'Afirmasi',
  aktifRplKk: 'Kebutuhan Khusus',
};

/**
 * A display-only mirror of `computeTotalMahasiswaBaru`/`computeTotalMahasiswaAktif`
 * (`src/backend/features/kriteria-2/lib/compute-total-mahasiswa-{baru,aktif}.ts`). The
 * import-boundary check (`pnpm check:conventions`) keeps a frontend file out of
 * `src/backend/**\/lib`, so both "Total…" figures here — the year card's key numbers and the
 * form's `DerivedField`s — are recomputed from the same six watched/raw fields rather than
 * imported; the backend helpers stay the single source of truth for what is actually validated
 * (V-10/V-11) and compiled. Same pattern `ewmp-form.component.tsx`'s `computeDisplayTotal` uses.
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

function formatTotal(value: number | null): string {
  return value === null ? '—' : formatNumberId(value);
}

export type DataMahasiswaFormProps = {
  cards: DataMahasiswaYearCard[];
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
 * The one `'use client'` wrapper for this screen (TRD §7.6 lists only this component for 2.A.1,
 * no separate panel): DESIGN §7.4's two-column type-Y layout, left `YearCardList`, right the
 * selected year's form. Selecting another year with unsaved edits triggers the unsaved-changes
 * guard (DESIGN §7.4) — `isDirty` is lifted from the per-year form below via `onDirtyChange`,
 * since the `useForm` instance lives there and remounts (by `key`) once a switch is confirmed.
 */
export function DataMahasiswaForm({ cards, selectedYearId, bukti, isKaprodi, readOnly, returnedBy, returnedAt, historyEntries }: DataMahasiswaFormProps) {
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
            <CardTitle>Data per Tahun Akademik</CardTitle>
          </CardHeader>
          <CardContent>
            <YearCardList
              cards={cards.map(({ year, entry }): YearCard => ({
                year,
                status: entry?.status,
                metrics: entry
                  ? [
                      { label: 'Pendaftar', value: entry.pendaftar === null ? '—' : formatNumberId(entry.pendaftar) },
                      { label: 'Total Mahasiswa Baru', value: formatTotal(computeDisplayTotal([...BARU_REG_KEYS, ...BARU_RPL_KEYS].map((key) => entry[key]))) },
                      { label: 'Total Mahasiswa Aktif', value: formatTotal(computeDisplayTotal([...AKTIF_REG_KEYS, ...AKTIF_RPL_KEYS].map((key) => entry[key]))) },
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
            onHistory={() => router.push(`${pathname}?tahun=${selectedYearId}&riwayat=mhs_data:${selectedCard.entry?.id}`)}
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
  card: DataMahasiswaYearCard;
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

  const form = useForm<DataMahasiswaFormValues>({
    // `raw: true` keeps the resolver's transformed type equal to the form's own input type, which
    // is what `useActionForm` expects, and sends the raw strings to the action — the server schema
    // is what turns a blank input into `null`.
    resolver: zodResolver(dataMahasiswaSchema, undefined, { raw: true }),
    defaultValues: {
      id: entry?.id,
      rowVersion: entry?.rowVersion,
      intent: 'draft',
      warningNotes: {},
      buktiFileIds: initialBukti.map((file) => file.id),
      academicYearId: year.id,
      dayaTampung: entry?.dayaTampung ?? '',
      pendaftar: entry?.pendaftar ?? '',
      pendaftarAfirmasi: entry?.pendaftarAfirmasi ?? '',
      pendaftarKk: entry?.pendaftarKk ?? '',
      baruRegDiterima: entry?.baruRegDiterima ?? '',
      baruRegAfirmasi: entry?.baruRegAfirmasi ?? '',
      baruRegKk: entry?.baruRegKk ?? '',
      baruRplDiterima: entry?.baruRplDiterima ?? '',
      baruRplAfirmasi: entry?.baruRplAfirmasi ?? '',
      baruRplKk: entry?.baruRplKk ?? '',
      aktifRegDiterima: entry?.aktifRegDiterima ?? '',
      aktifRegAfirmasi: entry?.aktifRegAfirmasi ?? '',
      aktifRegKk: entry?.aktifRegKk ?? '',
      aktifRplDiterima: entry?.aktifRplDiterima ?? '',
      aktifRplAfirmasi: entry?.aktifRplAfirmasi ?? '',
      aktifRplKk: entry?.aktifRplKk ?? '',
    },
  });

  const { submitWithIntent, isSubmitting, pendingIntent, violations, errorMessage, warningNotes, setWarningNote, highlightMissingNotes } = useActionForm({
    form,
    action: saveDataMahasiswaAction,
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
  const countValues = useWatch({ control: form.control, name: ALL_COUNT_KEYS }) as (number | string | null | undefined)[];
  const fieldAt = (key: CountKey) => countValues[ALL_COUNT_KEYS.indexOf(key)];
  const totalBaru = computeDisplayTotal([...BARU_REG_KEYS, ...BARU_RPL_KEYS].map(fieldAt));
  const totalAktif = computeDisplayTotal([...AKTIF_REG_KEYS, ...AKTIF_RPL_KEYS].map(fieldAt));

  function renderCount(key: CountKey) {
    const value = fieldAt(key);
    return (
      <FormField key={key} id={key} label={COUNT_LABELS[key]} required error={errors[key]?.message}>
        <NumberInput value={typeof value === 'number' ? value : undefined} onChange={(next) => form.setValue(key, next ?? '', { shouldValidate: true, shouldDirty: true })} />
      </FormField>
    );
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>
          Data Mahasiswa — {year.label} ({year.startYear}/{year.startYear + 1})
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

        <fieldset disabled={readOnly} className="flex flex-col gap-6">
          {renderCount('dayaTampung')}

          <section className="flex flex-col gap-4 border-t border-border pt-6">
            <h2 className="text-[15px] font-semibold leading-[22px]">Calon Mahasiswa</h2>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">{renderCount('pendaftar')}{renderCount('pendaftarAfirmasi')}{renderCount('pendaftarKk')}</div>
          </section>

          <section className="flex flex-col gap-4 border-t border-border pt-6">
            <h2 className="text-[15px] font-semibold leading-[22px]">Mahasiswa Baru · Reguler</h2>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">{BARU_REG_KEYS.map((key) => renderCount(key))}</div>
          </section>

          <section className="flex flex-col gap-4">
            <h2 className="text-[15px] font-semibold leading-[22px]">Mahasiswa Baru · RPL</h2>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">{BARU_RPL_KEYS.map((key) => renderCount(key))}</div>
          </section>

          <DerivedField label="Total Mahasiswa Baru" value={totalBaru === null ? '—' : totalBaru} source="jumlah keenam kolom Mahasiswa Baru di atas" />

          <section className="flex flex-col gap-4 border-t border-border pt-6">
            <h2 className="text-[15px] font-semibold leading-[22px]">Mahasiswa Aktif · Reguler</h2>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">{AKTIF_REG_KEYS.map((key) => renderCount(key))}</div>
          </section>

          <section className="flex flex-col gap-4">
            <h2 className="text-[15px] font-semibold leading-[22px]">Mahasiswa Aktif · RPL</h2>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">{AKTIF_RPL_KEYS.map((key) => renderCount(key))}</div>
          </section>

          <DerivedField label="Total Mahasiswa Aktif" value={totalAktif === null ? '—' : totalAktif} source="jumlah keenam kolom Mahasiswa Aktif di atas" />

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
