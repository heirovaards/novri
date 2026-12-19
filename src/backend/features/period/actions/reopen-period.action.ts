'use server';

import { and, eq } from 'drizzle-orm';
import { reopenPeriodSchema } from '@shared/schemas/period/reopen-period.schema';
import type { ActionResult } from '@shared/types/action-result.type';
import { requireActorCapability } from '../../../auth/require-actor-capability';
import { lkpsPeriodTable } from '../../../db/tables/lkps-period.table';
import { DomainError } from '../../../shared/domain-error';
import { getCurrentProdiId } from '../../../shared/get-current-prodi-id';
import { runAction } from '../../../shared/run-action';
import { withActor } from '../../../shared/with-actor';
import { logAppEvent } from '../../audit/lib/log-app-event';
import { findOpenPeriod } from '../lib/find-open-period';

export type ReopenPeriodResult = {
  periodId: string;
  reopenedAt: Date;
};

/**
 * Reopens a locked period with a mandatory reason of at least 10 characters (PRD FR-15 AC5).
 * Earlier `period_snapshot` rows are strictly preserved; a subsequent submission creates `seq + 1`.
 * Rejects with `CONFLICT` if another period for the same prodi is already open (FR-03 AC2).
 */
export async function reopenPeriodAction(input: unknown): Promise<ActionResult<ReopenPeriodResult>> {
  return runAction(async () => {
    const actor = await requireActorCapability('period.reopen');
    const data = reopenPeriodSchema.parse(input);
    const prodiId = await getCurrentProdiId();

    return withActor(actor.id, async (tx) => {
      const [target] = await tx
        .select({ id: lkpsPeriodTable.id, status: lkpsPeriodTable.status })
        .from(lkpsPeriodTable)
        .where(and(eq(lkpsPeriodTable.id, data.periodId), eq(lkpsPeriodTable.prodiId, prodiId)))
        .limit(1);

      if (!target) throw new DomainError('NOT_FOUND', 'Periode tidak ditemukan.');
      if (target.status !== 'locked') throw new DomainError('CONFLICT', 'Periode sudah dalam status terbuka.');

      const existingOpen = await findOpenPeriod(tx, prodiId);
      if (existingOpen) {
        throw new DomainError('CONFLICT', 'Masih ada periode lain yang terbuka. Kunci periode tersebut terlebih dahulu.');
      }

      const reopenedAt = new Date();
      await tx
        .update(lkpsPeriodTable)
        .set({
          status: 'open',
          reopenedBy: actor.id,
          reopenedAt,
          reopenReason: data.reason,
        })
        .where(eq(lkpsPeriodTable.id, target.id));

      await logAppEvent(tx, {
        action: 'period_reopen',
        actorUserId: actor.id,
        entityType: 'lkps_period',
        entityId: target.id,
        prodiId,
        meta: { reason: data.reason },
      });

      return { periodId: target.id, reopenedAt };
    });
  });
}
