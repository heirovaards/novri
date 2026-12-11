'use server';

import { eq } from 'drizzle-orm';
import { submitPeriodSchema } from '@shared/schemas/period/submit-period.schema';
import type { ActionResult } from '@shared/types/action-result.type';
import { requireActorCapability } from '../../../auth/require-actor-capability';
import { lkpsPeriodTable } from '../../../db/tables/lkps-period.table';
import { DomainError } from '../../../shared/domain-error';
import { getCurrentProdiId } from '../../../shared/get-current-prodi-id';
import { runAction } from '../../../shared/run-action';
import { withActor } from '../../../shared/with-actor';
import { logAppEvent } from '../../audit/lib/log-app-event';
import { assertPeriodOpen } from '../lib/assert-period-open';
import { buildPeriodSnapshot } from '../lib/build-period-snapshot';
import { computePeriodSubmissionCheck } from '../lib/compute-period-submission-check';

export type SubmitPeriodResult = {
  periodId: string;
  snapshotId: string;
  seq: number;
  lockedAt: Date;
};

/**
 * Submits and locks the open period in one `withActor` transaction (PRD FR-15 AC1-AC3, AC6).
 *
 * Recomputes the submission check server-side so gaps cannot be bypassed by skipping the UI
 * dialog; builds an immutable `period_snapshot` (`seq = prev + 1`) + stored `.xlsx` workbook;
 * locks the period; and logs `period_lock`.
 */
export async function submitPeriodAction(input: unknown): Promise<ActionResult<SubmitPeriodResult>> {
  return runAction(async () => {
    const actor = await requireActorCapability('period.submit');
    const data = submitPeriodSchema.parse(input);
    const prodiId = await getCurrentProdiId();

    return withActor(actor.id, async (tx) => {
      const period = await assertPeriodOpen(tx, prodiId);
      if (period.id !== data.periodId) {
        throw new DomainError('CONFLICT', 'Periode yang dipilih bukan periode aktif yang sedang terbuka.');
      }

      const check = await computePeriodSubmissionCheck(tx, { prodiId, period });
      if (check.hasGaps && !data.acknowledgeGaps) {
        throw new DomainError(
          'VALIDATION_FAILED',
          'Masih ada data yang belum lengkap. Centang pernyataan pemahaman untuk melanjutkan.',
        );
      }

      const snapshot = await buildPeriodSnapshot(tx, {
        prodiId,
        period,
        actor: { id: actor.id, name: actor.name },
        check,
      });

      const lockedAt = new Date();
      await tx
        .update(lkpsPeriodTable)
        .set({ status: 'locked', lockedAt, lockedBy: actor.id })
        .where(eq(lkpsPeriodTable.id, period.id));

      await logAppEvent(tx, {
        action: 'period_lock',
        actorUserId: actor.id,
        entityType: 'lkps_period',
        entityId: period.id,
        prodiId,
        meta: {
          seq: snapshot.seq,
          acknowledgedGaps: check.hasGaps && data.acknowledgeGaps,
          completeTables: snapshot.payload.summary.completeTables,
          totalTables: snapshot.payload.summary.totalTables,
        },
      });

      return {
        periodId: period.id,
        snapshotId: snapshot.id,
        seq: snapshot.seq,
        lockedAt,
      };
    });
  });
}
