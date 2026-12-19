'use client';

import { useRouter } from 'next/navigation';
import { useForm, useWatch } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Loader2, RotateCcw } from 'lucide-react';
import { cn } from 'cn';
import { defaultScoringWeights } from '@shared/constants/default-scoring-weights';
import { scoringWeightsSchema } from '@shared/schemas/settings/scoring-weights.schema';
import type { CriterionWeightKey, ScoringWeights } from '@shared/types/accreditation-score.type';
import { updateScoringWeightsAction } from '@backend/features/settings/actions/update-scoring-weights.action';
import { useActionForm } from '../../../shared/hooks/use-action-form';
import { useUnsavedChangesGuard } from '../../../shared/hooks/use-unsaved-changes-guard';
import { FormField } from '../../../shared/components/form/form-field.component';
import { ConfirmDialog } from '../../../shared/components/overlay/confirm-dialog.component';
import { Alert, AlertDescription } from '../../../shared/components/ui/alert';
import { Button } from '../../../shared/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '../../../shared/components/ui/card';
import { Input } from '../../../shared/components/ui/input';

const CRITERION_FIELDS: { key: CriterionWeightKey; label: string }[] = [
  { key: 'k1', label: 'Kriteria 1 — Budaya Mutu (%)' },
  { key: 'k2', label: 'Kriteria 2 — Relevansi Pendidikan (%)' },
  { key: 'k3', label: 'Kriteria 3 — Relevansi Penelitian (%)' },
  { key: 'k4', label: 'Kriteria 4 — Relevansi PkM (%)' },
  { key: 'k5', label: 'Kriteria 5 — Akuntabilitas (%)' },
  { key: 'k6', label: 'Kriteria 6 — Diferensiasi Misi (%)' },
];

export function ScoringWeightsForm({ initial }: { initial: ScoringWeights }) {
  const router = useRouter();
  const form = useForm<ScoringWeights>({
    resolver: zodResolver(scoringWeightsSchema),
    defaultValues: initial,
  });

  const { submit, isSubmitting, errorMessage } = useActionForm({
    form,
    action: updateScoringWeightsAction,
    successMessage: 'Bobot penilaian akreditasi disimpan.',
    onSuccess: () => {
      form.reset(form.getValues());
      router.refresh();
    },
  });

  const guard = useUnsavedChangesGuard({
    isDirty: form.formState.isDirty,
    onDiscard: () => form.reset(),
  });

  const watched = useWatch({ control: form.control });
  const rawTotal = CRITERION_FIELDS.reduce((sum, field) => {
    const val = watched[field.key];
    return sum + (typeof val === 'number' && Number.isFinite(val) ? val : 0);
  }, 0);
  const totalRounded = Math.round(rawTotal * 100) / 100;
  const isTotalExact = Math.round(rawTotal * 100) === 10000;

  function applyDefaults() {
    for (const field of CRITERION_FIELDS) {
      form.setValue(field.key, defaultScoringWeights[field.key], { shouldDirty: true, shouldValidate: true });
    }
  }

  return (
    <>
      <Card className="max-w-xl">
        <CardHeader>
          <CardTitle>Bobot Estimasi Skor Akreditasi [CONFIRM]</CardTitle>
          <CardDescription>
            Sesuaikan bobot enam kriteria sesuai matriks SALAM INFOKOM tanpa mengubah kode. Total bobot harus tepat
            100%.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={submit} className="flex flex-col gap-4">
            {errorMessage ? (
              <Alert variant="danger">
                <AlertDescription>{errorMessage}</AlertDescription>
              </Alert>
            ) : null}

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              {CRITERION_FIELDS.map((field) => (
                <FormField
                  key={field.key}
                  id={`weight-${field.key}`}
                  label={field.label}
                  required
                  error={form.formState.errors[field.key]?.message}
                >
                  <Input
                    id={`weight-${field.key}`}
                    type="number"
                    step="0.5"
                    min={0}
                    max={100}
                    {...form.register(field.key, { valueAsNumber: true })}
                  />
                </FormField>
              ))}
            </div>

            <div
              className={cn(
                'flex items-center justify-between rounded-md px-3 py-2 text-sm font-medium tabular-nums',
                isTotalExact ? 'bg-success-soft text-success-soft-fg' : 'bg-danger-soft text-danger-soft-fg',
              )}
            >
              <span>Total bobot</span>
              <span>
                {totalRounded.toLocaleString('id-ID', { minimumFractionDigits: 0, maximumFractionDigits: 2 })}% / 100%
              </span>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2">
              <Button type="button" variant="outline" onClick={applyDefaults} disabled={isSubmitting}>
                <RotateCcw aria-hidden className="size-4" />
                Kembalikan Bobot Bawaan
              </Button>
              <Button type="submit" disabled={isSubmitting}>
                {isSubmitting ? <Loader2 aria-hidden className="size-4 animate-spin" /> : null}
                Simpan Bobot
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>
      <ConfirmDialog
        open={guard.isPrompting}
        onOpenChange={(open) => !open && guard.keepEditing()}
        title="Perubahan belum disimpan"
        description="Perubahan pada bobot penilaian belum disimpan. Yakin ingin meninggalkan halaman ini?"
        confirmLabel="Tinggalkan"
        cancelLabel="Tetap di halaman"
        destructive
        onConfirm={guard.discard}
      />
    </>
  );
}
