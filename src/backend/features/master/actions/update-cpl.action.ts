'use server';

import { and, eq, ne } from 'drizzle-orm';
import { cplSchema } from '@shared/schemas/master/cpl.schema';
import type { ActionResult } from '@shared/types/action-result.type';
import { requireActorCapability } from '../../../auth/require-actor-capability';
import { runAction } from '../../../shared/run-action';
import { DomainError } from '../../../shared/domain-error';
import { withActor } from '../../../shared/with-actor';
import { getCurrentProdiId } from '../../../shared/get-current-prodi-id';
import { cplTable } from '../../../db/tables/cpl.table';
import { ruleV04MasterUnique } from '../../../lkps/validation/rules/v04-master-unique.rule';

export async function updateCplAction(input: unknown): Promise<ActionResult<void>> {
  return runAction(async () => {
    const actor = await requireActorCapability('master.manage');
    const data = cplSchema.parse(input);
    if (!data.id) throw new DomainError('INVALID_INPUT', 'ID CPL wajib diisi.');
    const id = data.id;
    const prodiId = await getCurrentProdiId();

    await withActor(actor.id, async (tx) => {
      const [existing] = await tx
        .select({ id: cplTable.id })
        .from(cplTable)
        .where(and(eq(cplTable.prodiId, prodiId), eq(cplTable.kode, data.kode), ne(cplTable.id, id)))
        .limit(1);
      const violation = ruleV04MasterUnique({ exists: !!existing, field: 'kode', fieldLabel: 'Kode CPL', value: data.kode });
      if (violation) throw new DomainError('INVALID_INPUT', violation.message, { fieldErrors: { [violation.field!]: violation.message } });

      await tx.update(cplTable).set({ kode: data.kode, deskripsi: data.deskripsi }).where(eq(cplTable.id, id));
    });
  });
}
