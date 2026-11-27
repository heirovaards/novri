import { and, eq, isNull } from 'drizzle-orm';
import type { EntryStatus } from '@shared/types/entry-status.type';
import type { SessionUser } from '@shared/types/session-user.type';
import type { db } from '../../../db/client';
import { kurikulumPemetaanTable } from '../../../db/tables/kurikulum-pemetaan.table';
import { DomainError } from '../../../shared/domain-error';
import { assertPeriodOpen } from '../../period/lib/assert-period-open';
import { transitionEntryStatus } from '../../../lkps/workflow/transition-entry-status';

type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];

export type TouchKurikulumPemetaanResult = { id: string; status: EntryStatus; rowVersion: number };

/**
 * PRD §7.2 rule 6, the only place it is implemented: every 2.B.1/2.B.2/2.B.3 cell write calls
 * this, inside the same transaction, right after making its own change. It gets or creates the
 * active period's single `kurikulum_pemetaan` row and applies the one `'touch'` transition —
 * the rule itself still lives entirely in `transitionEntryStatus` (TRD §13.1's invariant), this
 * function only owns the get-or-create and the `row_version` bump.
 */
export async function touchKurikulumPemetaan(tx: Tx, user: SessionUser): Promise<TouchKurikulumPemetaanResult> {
  const prodiId = user.prodiId;
  const period = await assertPeriodOpen(tx, prodiId);

  const [existing] = await tx
    .select()
    .from(kurikulumPemetaanTable)
    .where(and(eq(kurikulumPemetaanTable.periodId, period.id), isNull(kurikulumPemetaanTable.deletedAt)))
    .limit(1);

  if (!existing) {
    const [created] = await tx
      .insert(kurikulumPemetaanTable)
      .values({ periodId: period.id, prodiId, createdBy: user.id, updatedBy: user.id })
      .returning();
    if (!created) throw new DomainError('UNEXPECTED', 'Pemetaan Kurikulum gagal dibuat.');
    return { id: created.id, status: created.status as EntryStatus, rowVersion: created.rowVersion };
  }

  const patch = transitionEntryStatus({
    current: existing.status as EntryStatus,
    transition: 'touch',
    user,
    currentSelfVerified: existing.selfVerified,
  });

  const [updated] = await tx
    .update(kurikulumPemetaanTable)
    .set({ ...patch, updatedBy: user.id, updatedAt: new Date(), rowVersion: existing.rowVersion + 1 })
    .where(eq(kurikulumPemetaanTable.id, existing.id))
    .returning();
  if (!updated) throw new DomainError('UNEXPECTED', 'Pemetaan Kurikulum gagal diperbarui.');

  return { id: updated.id, status: updated.status as EntryStatus, rowVersion: updated.rowVersion };
}
