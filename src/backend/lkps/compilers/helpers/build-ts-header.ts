import type { HeaderCell } from '@shared/types/table-model.type';
import type { ResolvedPeriod } from '@shared/types/period.type';

/**
 * The year columns of a table, as the instrument labels them: the TS label alone ("TS-2"), never
 * the academic year, because PRD §8 prints the labels and §4.1 keeps the real year in the data.
 *
 * `range` matches `EntityConfig.yearRange`, so a table's header and the rows it reads cannot
 * cover different years.
 */
export function buildTsHeader(period: ResolvedPeriod, range: 'ts' | 'ts2_ts' | 'ts3_ts'): HeaderCell[] {
  if (range === 'ts3_ts') return [period.ts3, period.ts2, period.ts1, period.ts].map((year) => ({ label: year.label }));
  if (range === 'ts2_ts') return [period.ts2, period.ts1, period.ts].map((year) => ({ label: year.label }));
  return [{ label: period.ts.label }];
}
