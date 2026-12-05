import { sql } from 'drizzle-orm';
import type { SQL } from 'drizzle-orm';
import type { PgColumn } from 'drizzle-orm/pg-core';
import type { ResolvedPeriod } from '@shared/types/period.type';

/**
 * Sorts a `year`-anchored column (e.g. `publikasi.academic_year_id`, `hki.academic_year_id`)
 * into chronological TS-2/TS-1/TS order. `academic_year.id` is `uuid().defaultRandom()`, so
 * `ORDER BY` on the column itself sorts by a random value with no relation to which year it
 * names. Any row order that depends on "Tahun" (PRD §8.25/§8.26's own "Order: … then Tahun …")
 * needs this instead of a bare `asc(column)`.
 */
export function buildYearRank(column: PgColumn, period: Pick<ResolvedPeriod, 'ts2' | 'ts1' | 'ts'>): SQL<number> {
  return sql<number>`case when ${column} = ${period.ts2.id} then 0 when ${column} = ${period.ts1.id} then 1 when ${column} = ${period.ts.id} then 2 else 3 end`;
}
