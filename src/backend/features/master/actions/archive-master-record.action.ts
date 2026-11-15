'use server';

import { eq } from 'drizzle-orm';
import { archiveMasterRecordSchema } from '@shared/schemas/master/archive-master-record.schema';
import type { ActionResult } from '@shared/types/action-result.type';
import { requireActorCapability } from '../../../auth/require-actor-capability';
import { runAction } from '../../../shared/run-action';
import { withActor } from '../../../shared/with-actor';
import { dosenTable } from '../../../db/tables/dosen.table';
import { mahasiswaTable } from '../../../db/tables/mahasiswa.table';
import { mitraTable } from '../../../db/tables/mitra.table';
import { mataKuliahTable } from '../../../db/tables/mata-kuliah.table';
import { profilLulusanTable } from '../../../db/tables/profil-lulusan.table';
import { cplTable } from '../../../db/tables/cpl.table';
import { cpmkTable } from '../../../db/tables/cpmk.table';

const TABLES = {
  dosen: dosenTable,
  mahasiswa: mahasiswaTable,
  mitra: mitraTable,
  mata_kuliah: mataKuliahTable,
  profil_lulusan: profilLulusanTable,
  cpl: cplTable,
  cpmk: cpmkTable,
} as const;

export async function archiveMasterRecordAction(input: unknown): Promise<ActionResult<void>> {
  return runAction(async () => {
    const actor = await requireActorCapability('master.manage');
    const data = archiveMasterRecordSchema.parse(input);
    const table = TABLES[data.master];

    await withActor(actor.id, async (tx) => {
      await tx
        .update(table)
        .set({ archivedAt: data.archived ? new Date() : null })
        .where(eq(table.id, data.id));
    });
  });
}
