'use server';

import { and, eq, sql } from 'drizzle-orm';
import { profilLulusanSchema } from '@shared/schemas/master/profil-lulusan.schema';
import type { ActionResult } from '@shared/types/action-result.type';
import { requireActorCapability } from '../../../auth/require-actor-capability';
import { runAction } from '../../../shared/run-action';
import { DomainError } from '../../../shared/domain-error';
import { withActor } from '../../../shared/with-actor';
import { getCurrentProdiId } from '../../../shared/get-current-prodi-id';
import { profilLulusanTable } from '../../../db/tables/profil-lulusan.table';
import { ruleV04MasterUnique } from '../../../lkps/validation/rules/v04-master-unique.rule';

export async function createProfilLulusanAction(input: unknown): Promise<ActionResult<{ id: string }>> {
  return runAction(async () => {
    const actor = await requireActorCapability('master.manage');
    const data = profilLulusanSchema.parse(input);
    const prodiId = await getCurrentProdiId();

    const id = await withActor(actor.id, async (tx) => {
      const [existing] = await tx
        .select({ id: profilLulusanTable.id })
        .from(profilLulusanTable)
        .where(and(eq(profilLulusanTable.prodiId, prodiId), eq(profilLulusanTable.kode, data.kode)))
        .limit(1);
      const violation = ruleV04MasterUnique({ exists: !!existing, field: 'kode', fieldLabel: 'Kode PL', value: data.kode });
      if (violation) throw new DomainError('INVALID_INPUT', violation.message, { fieldErrors: { [violation.field!]: violation.message } });

      const [maxSortRow] = await tx
        .select({ maxSort: sql<number>`coalesce(max(${profilLulusanTable.sort}), -1)` })
        .from(profilLulusanTable)
        .where(eq(profilLulusanTable.prodiId, prodiId));

      const [created] = await tx
        .insert(profilLulusanTable)
        .values({ prodiId, kode: data.kode, deskripsi: data.deskripsi, sort: (maxSortRow?.maxSort ?? -1) + 1 })
        .returning({ id: profilLulusanTable.id });
      return created!.id;
    });

    return { id };
  });
}
