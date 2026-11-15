'use server';

import { and, eq } from 'drizzle-orm';
import { mahasiswaSchema } from '@shared/schemas/master/mahasiswa.schema';
import type { ActionResult } from '@shared/types/action-result.type';
import { requireActorCapability } from '../../../auth/require-actor-capability';
import { runAction } from '../../../shared/run-action';
import { DomainError } from '../../../shared/domain-error';
import { withActor } from '../../../shared/with-actor';
import { getCurrentProdiId } from '../../../shared/get-current-prodi-id';
import { mahasiswaTable } from '../../../db/tables/mahasiswa.table';
import { ruleV04MasterUnique } from '../../../lkps/validation/rules/v04-master-unique.rule';

export async function createMahasiswaAction(input: unknown): Promise<ActionResult<{ id: string }>> {
  return runAction(async () => {
    const actor = await requireActorCapability('master.manage');
    const data = mahasiswaSchema.parse(input);
    const prodiId = await getCurrentProdiId();

    const id = await withActor(actor.id, async (tx) => {
      const [existing] = await tx
        .select({ id: mahasiswaTable.id })
        .from(mahasiswaTable)
        .where(and(eq(mahasiswaTable.prodiId, prodiId), eq(mahasiswaTable.nim, data.nim)))
        .limit(1);
      const violation = ruleV04MasterUnique({ exists: !!existing, field: 'nim', fieldLabel: 'NIM', value: data.nim });
      if (violation) throw new DomainError('INVALID_INPUT', violation.message, { fieldErrors: { [violation.field!]: violation.message } });

      const [created] = await tx
        .insert(mahasiswaTable)
        .values({
          prodiId,
          nim: data.nim,
          nama: data.nama,
          angkatanYearId: data.angkatanYearId,
          jalur: data.jalur,
          isAfirmasi: data.isAfirmasi,
          isKebutuhanKhusus: data.isKebutuhanKhusus,
          status: data.status,
        })
        .returning({ id: mahasiswaTable.id });
      return created!.id;
    });

    return { id };
  });
}
