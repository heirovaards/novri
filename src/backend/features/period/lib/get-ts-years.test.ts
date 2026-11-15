import { describe, expect, it } from 'vitest';
import { getTsYears } from './get-ts-years';

describe('getTsYears', () => {
  it('derives TS-3..TS for TS 2025', () => {
    expect(getTsYears(2025)).toEqual([
      { label: 'TS-3', startYear: 2022 },
      { label: 'TS-2', startYear: 2023 },
      { label: 'TS-1', startYear: 2024 },
      { label: 'TS', startYear: 2025 },
    ]);
  });
});
