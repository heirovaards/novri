import type { TsLabel } from '@shared/types/period.type';

export function getTsYears(tsStartYear: number): { label: TsLabel; startYear: number }[] {
  return [
    { label: 'TS-3', startYear: tsStartYear - 3 },
    { label: 'TS-2', startYear: tsStartYear - 2 },
    { label: 'TS-1', startYear: tsStartYear - 1 },
    { label: 'TS', startYear: tsStartYear },
  ];
}
