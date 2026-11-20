import { entityTypes } from '@shared/constants/entity-types';
import type { ResolvedPeriod } from '@shared/types/period.type';
import { getEntityConfig } from '../../workflow/get-entity-config';
import type { Rule } from '../rule.type';

/**
 * V-03 (PRD §10): a year-anchored entry's academic year is one of the active period's years,
 * and which years those are comes from the entity's `yearRange` — TS only for Tabel 1.A.4,
 * 1.A.5 and 2.B.6, TS-3..TS for 2.A.1, TS-2..TS for the rest.
 *
 * Scope is `anchor: 'year'` only. A `year_values` entity keeps its years in child rows written
 * against the period's own year ids by `saveEntry`, which rejects any other key, so there is no
 * out-of-range year left for a rule to find.
 */
const yearsInRange: Record<'ts' | 'ts2_ts' | 'ts3_ts', (period: ResolvedPeriod) => string[]> = {
  ts: (period) => [period.ts.id],
  ts2_ts: (period) => [period.ts2.id, period.ts1.id, period.ts.id],
  ts3_ts: (period) => [period.ts3.id, period.ts2.id, period.ts1.id, period.ts.id],
};

export const ruleV03YearInPeriodRange: Rule = {
  id: 'V-03',
  severity: 'error',
  appliesTo: [...entityTypes],
  when: (ctx) => {
    const config = getEntityConfig(ctx.entityType);
    return config.anchor === 'year' && config.yearRange !== undefined;
  },
  check: (ctx) => {
    const range = getEntityConfig(ctx.entityType).yearRange!;
    const yearId = (ctx.row as { academicYearId?: string | null }).academicYearId;

    // A missing year is V-01's to report; saying it twice would put two messages on one field.
    if (!yearId || yearsInRange[range](ctx.period).includes(yearId)) return Promise.resolve(null);

    return Promise.resolve({
      ruleId: 'V-03',
      severity: 'error' as const,
      field: 'academicYearId',
      message: 'Tahun akademik di luar rentang periode aktif.',
    });
  },
};
