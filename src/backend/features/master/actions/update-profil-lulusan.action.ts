'use server';

import { and, eq, ne } from 'drizzle-orm';
import { profilLulusanSchema } from '@shared/schemas/master/profil-lulusan.schema';
import type { ActionResult } from '@shared/types/action-result.type';
import { requireActorCapability } from '../../../auth/require-actor-capability';
import { runAction } from '../../../shared/run-action';
import { DomainError } from '../../../shared/domain-error';
import { withActor } from '../../../shared/with-actor';
import { getCurrentProdiId } from '../../../shared/get-current-prodi-id';
import { profilLulusanTable } from '../../../db/tables/profil-lulusan.table';
import { ruleV04MasterUnique } from '../../../lkps/validation/rules/v04-master-unique.rule';

export async function updateProfilLulusanAction(input: unknown): Promise<ActionResult<void>> {
  return runAction(async () => {
    const actor = await requireActorCapability('master.manage');
    const data = profilLulusanSchema.parse(input);
    if (!data.id) throw new DomainError('INVALID_INPUT', 'ID profil lulusan wajib diisi.');
    const id = data.id;
    const prodiId = await getCurrentProdiId();

    await withActor(actor.id, async (tx) => {
      const [existing] = await tx
        .select({ id: profilLulusanTable.id })
        .from(profilLulusanTable)
        .where(and(eq(profilLulusanTable.prodiId, prodiId), eq(profilLulusanTable.kode, data.kode), ne(profilLulusanTable.id, id)))
        .limit(1);
      const violation = ruleV04MasterUnique({ exists: !!existing, field: 'kode', fieldLabel: 'Kode PL', value: data.kode });
      if (violation) throw new DomainError('INVALID_INPUT', violation.message, { fieldErrors: { [violation.field!]: violation.message } });

      await tx.update(profilLulusanTable).set({ kode: data.kode, deskripsi: data.deskripsi }).where(eq(profilLulusanTable.id, id));
    });
  });
}
