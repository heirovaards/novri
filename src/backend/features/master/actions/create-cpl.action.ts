'use server';

import { and, eq, sql } from 'drizzle-orm';
import { cplSchema } from '@shared/schemas/master/cpl.schema';
import type { ActionResult } from '@shared/types/action-result.type';
import { requireActorCapability } from '../../../auth/require-actor-capability';
import { runAction } from '../../../shared/run-action';
import { DomainError } from '../../../shared/domain-error';
import { withActor } from '../../../shared/with-actor';
import { getCurrentProdiId } from '../../../shared/get-current-prodi-id';
import { cplTable } from '../../../db/tables/cpl.table';
import { ruleV04MasterUnique } from '../../../lkps/validation/rules/v04-master-unique.rule';

export async function createCplAction(input: unknown): Promise<ActionResult<{ id: string }>> {
  return runAction(async () => {
    const actor = await requireActorCapability('master.manage');
    const data = cplSchema.parse(input);
    const prodiId = await getCurrentProdiId();

    const id = await withActor(actor.id, async (tx) => {
      const [existing] = await tx
        .select({ id: cplTable.id })
        .from(cplTable)
        .where(and(eq(cplTable.prodiId, prodiId), eq(cplTable.kode, data.kode)))
        .limit(1);
      const violation = ruleV04MasterUnique({ exists: !!existing, field: 'kode', fieldLabel: 'Kode CPL', value: data.kode });
      if (violation) throw new DomainError('INVALID_INPUT', violation.message, { fieldErrors: { [violation.field!]: violation.message } });

      const [maxSortRow] = await tx.select({ maxSort: sql<number>`coalesce(max(${cplTable.sort}), -1)` }).from(cplTable).where(eq(cplTable.prodiId, prodiId));

      const [created] = await tx
        .insert(cplTable)
        .values({ prodiId, kode: data.kode, deskripsi: data.deskripsi, sort: (maxSortRow?.maxSort ?? -1) + 1 })
        .returning({ id: cplTable.id });
      return created!.id;
    });

    return { id };
  });
}
