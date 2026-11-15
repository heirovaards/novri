import { and, eq } from 'drizzle-orm';
import { lkpsPeriodTable } from '../../../db/tables/lkps-period.table';
import { db } from '../../../db/client';

type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];

export async function findOpenPeriod(tx: typeof db | Tx, prodiId: string) {
  const [row] = await tx
    .select()
    .from(lkpsPeriodTable)
    .where(and(eq(lkpsPeriodTable.prodiId, prodiId), eq(lkpsPeriodTable.status, 'open')))
    .limit(1);
  return row ?? null;
}
