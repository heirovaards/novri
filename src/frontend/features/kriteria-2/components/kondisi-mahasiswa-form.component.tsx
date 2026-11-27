'use client';

import { useEffect, useState } from 'react';
import type { z } from 'zod';
import { useForm, useWatch } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { kondisiMahasiswaSchema } from '@shared/schemas/kriteria-2/kondisi-mahasiswa.schema';
import type { FileRef } from '@shared/types/file-ref.type';
import { saveKondisiMahasiswaAction } from '@backend/features/kriteria-2/actions/save-kondisi-mahasiswa.action';
import type { KondisiMahasiswaCard } from '@backend/features/kriteria-2/queries/list-kondisi-mahasiswa.query';
import { useActionForm } from '../../../shared/hooks/use-action-form';
import { Card, CardContent, CardHeader, CardTitle } from '../../../shared/components/ui/card';
import { FormField } from '../../../shared/components/form/form-field.component';
import { NumberInput } from '../../../shared/components/form/number-input.component';
import { EvidenceUploader } from '../../../shared/components/form/evidence-uploader.component';
import { Alert, AlertDescription } from '../../../shared/components/ui/alert';
import { EntryFormFooter } from '../../../shared/components/lkps/entry-form-footer.component';
import { ReturnNoteAlert } from '../../../shared/components/lkps/return-note-alert.component';
import { ValidationSummary } from '../../../shared/components/lkps/validation-summary.component';
import { DerivedField } from '../../../shared/components/lkps/derived-field.component';
import { TsChip } from '../../../shared/components/lkps/ts-chip.component';
import { StatusBadge } from '../../../shared/components/lkps/status-badge.component';

type KondisiMahasiswaFormValues = z.input<typeof kondisiMahasiswaSchema>;

const COUNT_FIELDS = [
  { key: 'aktifTs', label: 'Mahasiswa Aktif pada saat TS' },
  { key: 'lulusTs', label: 'Lulus pada saat TS' },
  { key: 'doTs', label: 'Mengundurkan Diri/DO pada saat TS' },
] as const;

const COUNT_FIELD_KEYS = COUNT_FIELDS.map((field) => field.key);

export type KondisiMahasiswaFormProps = {
  card: KondisiMahasiswaCard;
  isKaprodi: boolean;
  readOnly: boolean;
  returnedBy: string | null;
  returnedAt: Date | null;
  onSaved: () => void;
  onHistory?: () => void;
  /** Lets the panel guard switching cards while this one has unsaved edits (DESIGN §7.4). */
  onDirtyChange?: (dirty: boolean) => void;
};

/**
 * The right-hand form card of Tabel 2.A.3's work screen (DESIGN §7.4) — a plain `Card`, not
 * `EntitySheet`: this is a two-column inline layout, never a drawer, and there is nothing to
 * "close". Remounted per cohort by the panel (`key={card.year.id}`) so switching cards resets
 * `defaultValues` instead of carrying the previous one's edits.
 */
export function KondisiMahasiswaForm({ card, isKaprodi, readOnly, returnedBy, returnedAt, onSaved, onHistory, onDirtyChange }: KondisiMahasiswaFormProps) {
  const { row } = card;
  const initialBukti: FileRef[] = row?.bukti ?? [];
  const [bukti, setBukti] = useState<FileRef[]>(initialBukti);

  const form = useForm<KondisiMahasiswaFormValues>({
    resolver: zodResolver(kondisiMahasiswaSchema, undefined, { raw: true }),
    defaultValues: {
      id: row?.id,
      rowVersion: row?.rowVersion,
      intent: 'draft',
      warningNotes: {},
      buktiFileIds: initialBukti.map((file) => file.id),
      cohortYearId: card.year.id,
      aktifTs: row?.aktifTs ?? '',
      lulusTs: row?.lulusTs ?? '',
      doTs: row?.doTs ?? '',
    },
  });

  const { submitWithIntent, isSubmitting, pendingIntent, violations, errorMessage, warningNotes, setWarningNote, highlightMissingNotes } = useActionForm({
    form,
    action: saveKondisiMahasiswaAction,
    successMessageFor: (intent) => (intent === 'draft' ? 'Tersimpan sebagai draf.' : isKaprodi ? 'Tersimpan dan terverifikasi.' : 'Diajukan ke Kaprodi.'),
    onSuccess: onSaved,
  });

  const buktiDirty = bukti.length !== initialBukti.length || bukti.some((file, index) => file.id !== initialBukti[index]?.id);
  useEffect(() => onDirtyChange?.(form.formState.isDirty || buktiDirty), [form.formState.isDirty, buktiDirty, onDirtyChange]);

  function save(intent: 'draft' | 'submit') {
    form.setValue('buktiFileIds', bukti.map((file) => file.id));
    form.setValue('intent', intent);
    void submitWithIntent(intent);
  }

  const errors = form.formState.errors;
  const hints = card.verifiedBaru === null ? [`Tabel 2.A.1 ${card.year.label} belum terverifikasi; pemeriksaan silang dilewati.`] : [];
  // `useWatch` rather than `form.watch()`: the React Compiler cannot memoize a component that
  // calls the function `useForm()` hands back (react-hooks/incompatible-library).
  const countValues = useWatch({ control: form.control, name: COUNT_FIELD_KEYS }) as (number | string | null | undefined)[];

  return (
    <Card>
      <CardHeader className="flex flex-row items-center justify-between gap-2 border-b pb-6">
        <div className="flex items-center gap-2">
          <CardTitle>Kondisi Jumlah Mahasiswa</CardTitle>
          <TsChip year={card.year} />
        </div>
        {row ? <StatusBadge status={row.status} /> : null}
      </CardHeader>
      <CardContent className="flex flex-col gap-4">
        {row?.returnNote && returnedBy && returnedAt ? <ReturnNoteAlert returnedBy={returnedBy} returnedAt={returnedAt} note={row.returnNote} /> : null}
        {errorMessage ? (
          <Alert variant="danger">
            <AlertDescription>{errorMessage}</AlertDescription>
          </Alert>
        ) : null}

        <fieldset disabled={readOnly} className="flex flex-col gap-4">
          <DerivedField label="Mahasiswa Baru" value={card.verifiedBaru === null ? '—' : card.verifiedBaru} source="Total Mahasiswa Baru angkatan ini pada Tabel 2.A.1 (terverifikasi)" />

          {COUNT_FIELDS.map(({ key, label }, index) => {
            const value = countValues[index];
            return (
              <FormField key={key} id={key} label={label} required error={errors[key]?.message}>
                <NumberInput value={typeof value === 'number' ? value : undefined} onChange={(next) => form.setValue(key, next ?? '', { shouldValidate: true, shouldDirty: true })} />
              </FormField>
            );
          })}

          <EvidenceUploader value={bukti} onChange={setBukti} required={false} label="Lampiran internal" readOnly={readOnly} />
        </fieldset>

        <ValidationSummary
          violations={violations}
          warningNotes={warningNotes}
          onWarningNoteChange={setWarningNote}
          highlightMissingNotes={highlightMissingNotes}
          hints={hints}
          onFocusField={(field) => document.getElementById(field)?.focus()}
        />

        <EntryFormFooter
          status={row?.status}
          isKaprodi={isKaprodi}
          readOnly={readOnly}
          isSavingDraft={isSubmitting && pendingIntent === 'draft'}
          isSubmitting={isSubmitting && pendingIntent === 'submit'}
          onCancel={() => {
            form.reset();
            setBukti(initialBukti);
          }}
          onSaveDraft={() => save('draft')}
          onSubmit={() => save('submit')}
          onHistory={onHistory}
        />
      </CardContent>
    </Card>
  );
}
