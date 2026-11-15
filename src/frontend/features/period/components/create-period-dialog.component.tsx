'use client';

import { useMemo, useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { createPeriodSchema } from '@shared/schemas/period/create-period.schema';
import { createPeriodAction } from '@backend/features/period/actions/create-period.action';
import type { AcademicYearOption } from '@backend/features/period/queries/list-academic-years.query';
import { useActionForm } from '../../../shared/hooks/use-action-form';
import { FormField } from '../../../shared/components/form/form-field.component';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '../../../shared/components/ui/select';
import { Button } from '../../../shared/components/ui/button';
import { Alert, AlertDescription } from '../../../shared/components/ui/alert';
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '../../../shared/components/ui/dialog';

type CreatePeriodValues = { tsYearId: string };

export function CreatePeriodDialog({
  years,
  open,
  onOpenChange,
  onCreated,
}: {
  years: AcademicYearOption[];
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onCreated: () => void;
}) {
  const [selectedYearId, setSelectedYearId] = useState<string | undefined>(undefined);
  const form = useForm<CreatePeriodValues>({ resolver: zodResolver(createPeriodSchema), defaultValues: { tsYearId: '' } });
  const { submit, isSubmitting, errorMessage } = useActionForm({
    form,
    action: createPeriodAction,
    successMessage: 'Periode dibuat.',
    onSuccess: () => {
      onOpenChange(false);
      onCreated();
    },
  });

  const selectedStartYear = years.find((year) => year.id === selectedYearId)?.startYear;
  const derivedYears = useMemo(() => {
    if (selectedStartYear === undefined) return [];
    return (
      [
        ['TS-3', selectedStartYear - 3],
        ['TS-2', selectedStartYear - 2],
        ['TS-1', selectedStartYear - 1],
        ['TS', selectedStartYear],
      ] as const
    ).map(([label, startYear]) => ({ label, startYear, option: years.find((year) => year.startYear === startYear) }));
  }, [selectedStartYear, years]);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Buat Periode</DialogTitle>
        </DialogHeader>
        <form onSubmit={submit} className="flex flex-col gap-4">
          {errorMessage ? (
            <Alert variant="danger">
              <AlertDescription>{errorMessage}</AlertDescription>
            </Alert>
          ) : null}
          <FormField id="tsYearId" label="Tahun Akademik (TS)" required error={form.formState.errors.tsYearId?.message}>
            <Select
              value={selectedYearId}
              onValueChange={(value) => {
                setSelectedYearId(value);
                form.setValue('tsYearId', value, { shouldValidate: true });
              }}
            >
              <SelectTrigger id="tsYearId" className="w-full">
                <SelectValue placeholder="Pilih tahun akademik" />
              </SelectTrigger>
              <SelectContent>
                {years.map((year) => (
                  <SelectItem key={year.id} value={year.id}>
                    {year.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </FormField>
          {derivedYears.length > 0 ? (
            <div className="flex flex-col gap-1.5 rounded-md border border-border p-3 text-sm">
              {derivedYears.map(({ label, option }) => (
                <div key={label} className="flex items-center justify-between">
                  <span className="font-mono text-xs text-muted-foreground">{label}</span>
                  <span>{option?.label ?? '—'}</span>
                </div>
              ))}
            </div>
          ) : null}
          <DialogFooter>
            <Button type="submit" disabled={isSubmitting || !selectedYearId}>
              Buat Periode
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
