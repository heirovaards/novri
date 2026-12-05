'use server';

import { rekognisiLulusanSchema } from '@shared/schemas/kriteria-2/rekognisi-lulusan.schema';
import type { ActionResult } from '@shared/types/action-result.type';
import { requireActorCapability } from '../../../auth/require-actor-capability';
import { saveEntry } from '../../../lkps/workflow/save-entry';
import type { SaveEntryResult } from '../../../lkps/workflow/save-entry';
import { runAction } from '../../../shared/run-action';
import { rekognisiTahunTable } from '../../../db/tables/rekognisi-tahun.table';
import { saveYearValues } from '../lib/save-year-values';

/**
 * A new row of Tabel 2.D Rekognisi dan Apresiasi Kompetensi Lulusan (PRD §8.20) — type E,
 * `year_values`, owner Prodi. `rekognisi.ownerMode` is `'prodi'`, so only `entries.manage_all`
 * (Kaprodi, Admin Prodi) may write it, the same gate `dana`/`mhs_asal` use.
 */
export async function createRekognisiLulusanAction(input: unknown): Promise<ActionResult<SaveEntryResult>> {
  return runAction(async () => {
    const actor = await requireActorCapability('entries.manage_all');
    const data = rekognisiLulusanSchema.parse(input);

    return saveEntry({
      user: actor,
      entityType: 'rekognisi',
      intent: data.intent,
      values: { sumberId: data.sumberId, sumberCustom: data.sumberCustom, jenisPengakuan: data.jenisPengakuan },
      children: (tx, rekognisiId) => saveYearValues(tx, rekognisiTahunTable, 'rekognisiId', rekognisiId, data.years),
      evidence: { bukti: data.buktiFileIds },
      warningNotes: data.warningNotes,
    });
  });
}
