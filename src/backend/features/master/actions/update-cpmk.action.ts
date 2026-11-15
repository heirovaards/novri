'use server';

import { and, eq, ne } from 'drizzle-orm';
import { cpmkSchema } from '@shared/schemas/master/cpmk.schema';
import type { ActionResult } from '@shared/types/action-result.type';
import { requireActorCapability } from '../../../auth/require-actor-capability';
import { runAction } from '../../../shared/run-action';
import { DomainError } from '../../../shared/domain-error';
import { withActor } from '../../../shared/with-actor';
import { cpmkTable } from '../../../db/tables/cpmk.table';
import { ruleV04MasterUnique } from '../../../lkps/validation/rules/v04-master-unique.rule';

export async function updateCpmkAction(input: unknown): Promise<ActionResult<void>> {
  return runAction(async () => {
    const actor = await requireActorCapability('master.manage');
    const data = cpmkSchema.parse(input);
    if (!data.id) throw new DomainError('INVALID_INPUT', 'ID CPMK wajib diisi.');
    const id = data.id;

    await withActor(actor.id, async (tx) => {
      const [existing] = await tx
        .select({ id: cpmkTable.id })
        .from(cpmkTable)
        .where(and(eq(cpmkTable.cplId, data.cplId), eq(cpmkTable.kode, data.kode), ne(cpmkTable.id, id)))
        .limit(1);
      const violation = ruleV04MasterUnique({ exists: !!existing, field: 'kode', fieldLabel: 'Kode CPMK', value: data.kode });
      if (violation) throw new DomainError('INVALID_INPUT', violation.message, { fieldErrors: { [violation.field!]: violation.message } });

      await tx.update(cpmkTable).set({ cplId: data.cplId, kode: data.kode, deskripsi: data.deskripsi }).where(eq(cpmkTable.id, id));
    });
  });
}
