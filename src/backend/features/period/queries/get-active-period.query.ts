import { cache } from 'react';
import { desc, eq } from 'drizzle-orm';
import type { ResolvedPeriod } from '@shared/types/period.type';
import { lkpsPeriodTable } from '../../../db/tables/lkps-period.table';
import { db } from '../../../db/client';
import { getCurrentProdiId } from '../../../shared/get-current-prodi-id';
import { findOpenPeriod } from '../lib/find-open-period';
import { resolvePeriodYears } from '../lib/resolve-period-years';

export const getActivePeriodQuery = cache(async (): Promise<ResolvedPeriod | null> => {
  const prodiId = await getCurrentProdiId();

  const open = await findOpenPeriod(db, prodiId);
  if (open) return resolvePeriodYears(db, open);

  const [mostRecentLocked] = await db
    .select()
    .from(lkpsPeriodTable)
    .where(eq(lkpsPeriodTable.prodiId, prodiId))
    .orderBy(desc(lkpsPeriodTable.lockedAt))
    .limit(1);
  if (!mostRecentLocked) return null;

  return resolvePeriodYears(db, mostRecentLocked);
});
