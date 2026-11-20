import type { ResolvedPeriod } from '@shared/types/period.type';

/**
 * The academic-year ids an entity's `yearRange` covers inside one period, newest last.
 *
 * Two callers needed this independently — narrowing a year-anchored entity's rows, and deciding
 * which years a type Y table still owes a record for — so it lives here rather than privately in
 * each. An entity with no `yearRange` is TS-only, which is what TRD §11 means by `year = TS`.
 */
export function getPeriodYearIds(period: ResolvedPeriod, yearRange: 'ts' | 'ts2_ts' | 'ts3_ts' | undefined): string[] {
  if (yearRange === 'ts3_ts') return [period.ts3.id, period.ts2.id, period.ts1.id, period.ts.id];
  if (yearRange === 'ts2_ts') return [period.ts2.id, period.ts1.id, period.ts.id];
  return [period.ts.id];
}
