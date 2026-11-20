'use client';

import type { ResolvedYear } from '@shared/types/period.type';
import { TsChip } from '../lkps/ts-chip.component';
import { MoneyInput } from './money-input.component';
import { NumberInput } from './number-input.component';

export function YearAmountGrid({
  idPrefix,
  years,
  /** Keyed by `academicYearId`, matching `yearValuesSchema`. */
  values,
  onChange,
  mode = 'money',
  disabled,
}: {
  idPrefix: string;
  years: ResolvedYear[];
  values: Record<string, number | null>;
  onChange: (academicYearId: string, value: number | null) => void;
  mode?: 'money' | 'int';
  disabled?: boolean;
}) {
  return (
    <div className="grid gap-3 sm:grid-cols-3">
      {years.map((year) => {
        const fieldId = `${idPrefix}-${year.id}`;
        const value = values[year.id];

        return (
          <div key={year.id} className="flex flex-col gap-1.5">
            <label htmlFor={fieldId} className="flex">
              <TsChip year={year} />
            </label>
            {mode === 'money' ? (
              <MoneyInput id={fieldId} value={value ?? undefined} onChange={(next) => onChange(year.id, next ?? null)} disabled={disabled} />
            ) : (
              <NumberInput id={fieldId} value={value ?? undefined} onChange={(next) => onChange(year.id, next ?? null)} disabled={disabled} />
            )}
          </div>
        );
      })}
    </div>
  );
}
