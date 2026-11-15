'use server';

import { and, eq } from 'drizzle-orm';
import { createPeriodSchema } from '@shared/schemas/period/create-period.schema';
import type { ActionResult } from '@shared/types/action-result.type';
import { requireActorCapability } from '../../../auth/require-actor-capability';
import { runAction } from '../../../shared/run-action';
import { DomainError } from '../../../shared/domain-error';
import { withActor } from '../../../shared/with-actor';
import { getCurrentProdiId } from '../../../shared/get-current-prodi-id';
import { logAppEvent } from '../../audit/lib/log-app-event';
import { lkpsPeriodTable } from '../../../db/tables/lkps-period.table';
import { findOpenPeriod } from '../lib/find-open-period';

export async function createPeriodAction(input: unknown): Promise<ActionResult<{ id: string }>> {
  return runAction(async () => {
    const actor = await requireActorCapability('period.create');
    const data = createPeriodSchema.parse(input);
    const prodiId = await getCurrentProdiId();

    const id = await withActor(actor.id, async (tx) => {
      const open = await findOpenPeriod(tx, prodiId);
      if (open) throw new DomainError('CONFLICT', 'Sudah ada periode yang terbuka. Tutup periode tersebut terlebih dahulu.');

      const [duplicate] = await tx
        .select({ id: lkpsPeriodTable.id })
        .from(lkpsPeriodTable)
        .where(and(eq(lkpsPeriodTable.prodiId, prodiId), eq(lkpsPeriodTable.tsYearId, data.tsYearId)))
        .limit(1);
      if (duplicate) throw new DomainError('CONFLICT', 'Periode untuk tahun akademik ini sudah pernah dibuat.');

      const [created] = await tx.insert(lkpsPeriodTable).values({ prodiId, tsYearId: data.tsYearId, createdBy: actor.id }).returning({ id: lkpsPeriodTable.id });
      await logAppEvent(tx, { action: 'period_create', actorUserId: actor.id, entityType: 'lkps_period', entityId: created!.id, prodiId });
      return created!.id;
    });

    return { id };
  });
}
