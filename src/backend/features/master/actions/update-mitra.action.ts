'use server';

import { and, eq, ne } from 'drizzle-orm';
import { mitraSchema } from '@shared/schemas/master/mitra.schema';
import type { ActionResult } from '@shared/types/action-result.type';
import { requireActorCapability } from '../../../auth/require-actor-capability';
import { runAction } from '../../../shared/run-action';
import { DomainError } from '../../../shared/domain-error';
import { withActor } from '../../../shared/with-actor';
import { getCurrentProdiId } from '../../../shared/get-current-prodi-id';
import { mitraTable } from '../../../db/tables/mitra.table';
import { ruleV04MasterUnique } from '../../../lkps/validation/rules/v04-master-unique.rule';

export async function updateMitraAction(input: unknown): Promise<ActionResult<void>> {
  return runAction(async () => {
    const actor = await requireActorCapability('master.manage');
    const data = mitraSchema.parse(input);
    if (!data.id) throw new DomainError('INVALID_INPUT', 'ID mitra wajib diisi.');
    const id = data.id;
    const prodiId = await getCurrentProdiId();

    await withActor(actor.id, async (tx) => {
      const [existing] = await tx
        .select({ id: mitraTable.id })
        .from(mitraTable)
        .where(and(eq(mitraTable.prodiId, prodiId), eq(mitraTable.nama, data.nama), ne(mitraTable.id, id)))
        .limit(1);
      const violation = ruleV04MasterUnique({ exists: !!existing, field: 'nama', fieldLabel: 'Nama Mitra', value: data.nama });
      if (violation) throw new DomainError('INVALID_INPUT', violation.message, { fieldErrors: { [violation.field!]: violation.message } });

      await tx.update(mitraTable).set({ nama: data.nama, jenisId: data.jenisId, negara: data.negara }).where(eq(mitraTable.id, id));
    });
  });
}
