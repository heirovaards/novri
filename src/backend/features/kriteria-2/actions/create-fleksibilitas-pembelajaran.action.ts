'use server';

import { fleksibilitasPembelajaranSchema } from '@shared/schemas/kriteria-2/fleksibilitas-pembelajaran.schema';
import type { ActionResult } from '@shared/types/action-result.type';
import { requireActorCapability } from '../../../auth/require-actor-capability';
import { saveEntry } from '../../../lkps/workflow/save-entry';
import type { SaveEntryResult } from '../../../lkps/workflow/save-entry';
import { runAction } from '../../../shared/run-action';
import { fleksibilitasTahunTable } from '../../../db/tables/fleksibilitas-tahun.table';
import { saveYearValues } from '../lib/save-year-values';

/**
 * A new row of Tabel 2.C Fleksibilitas Dalam Proses Pembelajaran (PRD §8.19) — type E,
 * `year_values`, owner Prodi. `fleksibilitas.ownerMode` is `'prodi'`, so only `entries.manage_all`
 * (Kaprodi, Admin Prodi) may write it, the same gate `dana`/`mhs_asal` use.
 */
export async function createFleksibilitasPembelajaranAction(input: unknown): Promise<ActionResult<SaveEntryResult>> {
  return runAction(async () => {
    const actor = await requireActorCapability('entries.manage_all');
    const data = fleksibilitasPembelajaranSchema.parse(input);

    return saveEntry({
      user: actor,
      entityType: 'fleksibilitas',
      intent: data.intent,
      values: { bentukId: data.bentukId, labelCustom: data.labelCustom },
      children: (tx, fleksibilitasId) => saveYearValues(tx, fleksibilitasTahunTable, 'fleksibilitasId', fleksibilitasId, data.years),
      evidence: { bukti: data.buktiFileIds },
      warningNotes: data.warningNotes,
    });
  });
}
