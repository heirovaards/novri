'use server';

import { and, eq } from 'drizzle-orm';
import { dosenSchema } from '@shared/schemas/master/dosen.schema';
import type { ActionResult } from '@shared/types/action-result.type';
import { requireActorCapability } from '../../../auth/require-actor-capability';
import { runAction } from '../../../shared/run-action';
import { DomainError } from '../../../shared/domain-error';
import { withActor } from '../../../shared/with-actor';
import { getCurrentProdiId } from '../../../shared/get-current-prodi-id';
import { dosenTable } from '../../../db/tables/dosen.table';
import { dosenYearTable } from '../../../db/tables/dosen-year.table';
import { ruleV04MasterUnique } from '../../../lkps/validation/rules/v04-master-unique.rule';

export async function createDosenAction(input: unknown): Promise<ActionResult<{ id: string }>> {
  return runAction(async () => {
    const actor = await requireActorCapability('master.manage');
    const data = dosenSchema.parse(input);
    const prodiId = await getCurrentProdiId();

    const id = await withActor(actor.id, async (tx) => {
      const [existing] = await tx
        .select({ id: dosenTable.id })
        .from(dosenTable)
        .where(and(eq(dosenTable.prodiId, prodiId), eq(dosenTable.nidn, data.nidn)))
        .limit(1);
      const violation = ruleV04MasterUnique({ exists: !!existing, field: 'nidn', fieldLabel: 'NIDN', value: data.nidn });
      if (violation) throw new DomainError('INVALID_INPUT', violation.message, { fieldErrors: { [violation.field!]: violation.message } });

      const [created] = await tx
        .insert(dosenTable)
        .values({ prodiId, nidn: data.nidn, nama: data.nama, pendidikanTerakhir: data.pendidikanTerakhir, jabatanFungsional: data.jabatanFungsional })
        .returning({ id: dosenTable.id });

      for (const status of data.yearStatuses) {
        await tx
          .insert(dosenYearTable)
          .values({ dosenId: created!.id, academicYearId: status.academicYearId, isDtpr: status.isDtpr, jabatanStrukturalId: status.jabatanStrukturalId })
          .onConflictDoUpdate({
            target: [dosenYearTable.dosenId, dosenYearTable.academicYearId],
            set: { isDtpr: status.isDtpr, jabatanStrukturalId: status.jabatanStrukturalId },
          });
      }

      return created!.id;
    });

    return { id };
  });
}
