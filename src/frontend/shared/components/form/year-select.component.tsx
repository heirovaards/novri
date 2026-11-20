'use client';

import type { ResolvedYear } from '@shared/types/period.type';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '../ui/select';

export function YearSelect({
  id,
  years,
  value,
  onChange,
  placeholder = 'Pilih tahun akademik',
  disabled,
}: {
  id?: string;
  /** The period's years, newest first or oldest first as the caller prefers. */
  years: ResolvedYear[];
  value: string | undefined;
  onChange: (academicYearId: string) => void;
  placeholder?: string;
  disabled?: boolean;
}) {
  return (
    <Select value={value ?? ''} onValueChange={onChange} disabled={disabled}>
      <SelectTrigger id={id}>
        <SelectValue placeholder={placeholder} />
      </SelectTrigger>
      <SelectContent>
        {years.map((year) => (
          <SelectItem key={year.id} value={year.id}>
            {year.label} · {year.startYear}/{year.startYear + 1}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}
