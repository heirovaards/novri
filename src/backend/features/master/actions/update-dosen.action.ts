'use server';

import { and, eq, ne } from 'drizzle-orm';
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

export async function updateDosenAction(input: unknown): Promise<ActionResult<void>> {
  return runAction(async () => {
    const actor = await requireActorCapability('master.manage');
    const data = dosenSchema.parse(input);
    if (!data.id) throw new DomainError('INVALID_INPUT', 'ID dosen wajib diisi.');
    const id = data.id;
    const prodiId = await getCurrentProdiId();

    await withActor(actor.id, async (tx) => {
      const [existing] = await tx
        .select({ id: dosenTable.id })
        .from(dosenTable)
        .where(and(eq(dosenTable.prodiId, prodiId), eq(dosenTable.nidn, data.nidn), ne(dosenTable.id, id)))
        .limit(1);
      const violation = ruleV04MasterUnique({ exists: !!existing, field: 'nidn', fieldLabel: 'NIDN', value: data.nidn });
      if (violation) throw new DomainError('INVALID_INPUT', violation.message, { fieldErrors: { [violation.field!]: violation.message } });

      await tx
        .update(dosenTable)
        .set({ nidn: data.nidn, nama: data.nama, pendidikanTerakhir: data.pendidikanTerakhir, jabatanFungsional: data.jabatanFungsional })
        .where(eq(dosenTable.id, id));

      for (const status of data.yearStatuses) {
        await tx
          .insert(dosenYearTable)
          .values({ dosenId: id, academicYearId: status.academicYearId, isDtpr: status.isDtpr, jabatanStrukturalId: status.jabatanStrukturalId })
          .onConflictDoUpdate({
            target: [dosenYearTable.dosenId, dosenYearTable.academicYearId],
            set: { isDtpr: status.isDtpr, jabatanStrukturalId: status.jabatanStrukturalId },
          });
      }
    });
  });
}
