'use server';

import { and, eq, sql } from 'drizzle-orm';
import { cpmkSchema } from '@shared/schemas/master/cpmk.schema';
import type { ActionResult } from '@shared/types/action-result.type';
import { requireActorCapability } from '../../../auth/require-actor-capability';
import { runAction } from '../../../shared/run-action';
import { DomainError } from '../../../shared/domain-error';
import { withActor } from '../../../shared/with-actor';
import { cpmkTable } from '../../../db/tables/cpmk.table';
import { ruleV04MasterUnique } from '../../../lkps/validation/rules/v04-master-unique.rule';

export async function createCpmkAction(input: unknown): Promise<ActionResult<{ id: string }>> {
  return runAction(async () => {
    const actor = await requireActorCapability('master.manage');
    const data = cpmkSchema.parse(input);

    const id = await withActor(actor.id, async (tx) => {
      const [existing] = await tx
        .select({ id: cpmkTable.id })
        .from(cpmkTable)
        .where(and(eq(cpmkTable.cplId, data.cplId), eq(cpmkTable.kode, data.kode)))
        .limit(1);
      const violation = ruleV04MasterUnique({ exists: !!existing, field: 'kode', fieldLabel: 'Kode CPMK', value: data.kode });
      if (violation) throw new DomainError('INVALID_INPUT', violation.message, { fieldErrors: { [violation.field!]: violation.message } });

      const [maxSortRow] = await tx
        .select({ maxSort: sql<number>`coalesce(max(${cpmkTable.sort}), -1)` })
        .from(cpmkTable)
        .where(eq(cpmkTable.cplId, data.cplId));

      const [created] = await tx
        .insert(cpmkTable)
        .values({ cplId: data.cplId, kode: data.kode, deskripsi: data.deskripsi, sort: (maxSortRow?.maxSort ?? -1) + 1 })
        .returning({ id: cpmkTable.id });
      return created!.id;
    });

    return { id };
  });
}
