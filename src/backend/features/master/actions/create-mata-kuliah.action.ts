'use server';

import { and, eq } from 'drizzle-orm';
import { mataKuliahSchema } from '@shared/schemas/master/mata-kuliah.schema';
import type { ActionResult } from '@shared/types/action-result.type';
import { requireActorCapability } from '../../../auth/require-actor-capability';
import { runAction } from '../../../shared/run-action';
import { DomainError } from '../../../shared/domain-error';
import { withActor } from '../../../shared/with-actor';
import { getCurrentProdiId } from '../../../shared/get-current-prodi-id';
import { mataKuliahTable } from '../../../db/tables/mata-kuliah.table';
import { mkDosenTable } from '../../../db/tables/mk-dosen.table';
import { ruleV04MasterUnique } from '../../../lkps/validation/rules/v04-master-unique.rule';

export async function createMataKuliahAction(input: unknown): Promise<ActionResult<{ id: string }>> {
  return runAction(async () => {
    const actor = await requireActorCapability('master.manage');
    const data = mataKuliahSchema.parse(input);
    const prodiId = await getCurrentProdiId();

    const id = await withActor(actor.id, async (tx) => {
      const [existing] = await tx
        .select({ id: mataKuliahTable.id })
        .from(mataKuliahTable)
        .where(and(eq(mataKuliahTable.prodiId, prodiId), eq(mataKuliahTable.kode, data.kode)))
        .limit(1);
      const violation = ruleV04MasterUnique({ exists: !!existing, field: 'kode', fieldLabel: 'Kode MK', value: data.kode });
      if (violation) throw new DomainError('INVALID_INPUT', violation.message, { fieldErrors: { [violation.field!]: violation.message } });

      const [created] = await tx
        .insert(mataKuliahTable)
        .values({ prodiId, kode: data.kode, nama: data.nama, sks: data.sks, semester: data.semester })
        .returning({ id: mataKuliahTable.id });

      for (const dosenId of data.pengampuDosenIds) {
        await tx.insert(mkDosenTable).values({ mataKuliahId: created!.id, dosenId }).onConflictDoNothing();
      }

      return created!.id;
    });

    return { id };
  });
}
