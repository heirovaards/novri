import { desc, eq } from 'drizzle-orm';
import type { PeriodStatus } from '@shared/types/period.type';
import { requireCapability } from '../../../auth/require-capability';
import { lkpsPeriodTable } from '../../../db/tables/lkps-period.table';
import { academicYearTable } from '../../../db/tables/academic-year.table';
import { db } from '../../../db/client';
import { getCurrentProdiId } from '../../../shared/get-current-prodi-id';

export type PeriodListRow = {
  id: string;
  status: PeriodStatus;
  tsYearId: string;
  tsLabel: string;
  createdAt: Date;
  lockedAt: Date | null;
};

export async function listPeriodsQuery(): Promise<PeriodListRow[]> {
  await requireCapability('period.view');
  const prodiId = await getCurrentProdiId();

  const rows = await db
    .select({
      id: lkpsPeriodTable.id,
      status: lkpsPeriodTable.status,
      tsYearId: lkpsPeriodTable.tsYearId,
      tsLabel: academicYearTable.label,
      createdAt: lkpsPeriodTable.createdAt,
      lockedAt: lkpsPeriodTable.lockedAt,
    })
    .from(lkpsPeriodTable)
    .innerJoin(academicYearTable, eq(academicYearTable.id, lkpsPeriodTable.tsYearId))
    .where(eq(lkpsPeriodTable.prodiId, prodiId))
    .orderBy(desc(lkpsPeriodTable.createdAt));

  return rows;
}
