import { desc, eq } from 'drizzle-orm';
import type { ResolvedPeriod } from '@shared/types/period.type';
import { lkpsPeriodTable } from '../../../db/tables/lkps-period.table';
import { db } from '../../../db/client';
import { DomainError } from '../../../shared/domain-error';
import { findOpenPeriod } from './find-open-period';
import { resolvePeriodYears } from './resolve-period-years';

type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];

export async function assertPeriodOpen(tx: typeof db | Tx, prodiId: string): Promise<ResolvedPeriod> {
  const open = await findOpenPeriod(tx, prodiId);
  if (open) return resolvePeriodYears(tx, open);

  const [mostRecent] = await tx.select().from(lkpsPeriodTable).where(eq(lkpsPeriodTable.prodiId, prodiId)).orderBy(desc(lkpsPeriodTable.createdAt)).limit(1);
  if (mostRecent) throw new DomainError('PERIOD_LOCKED', 'Periode LKPS sedang terkunci.');
  throw new DomainError('NO_ACTIVE_PERIOD', 'Belum ada periode LKPS. Kaprodi perlu membuat periode terlebih dahulu.');
}
