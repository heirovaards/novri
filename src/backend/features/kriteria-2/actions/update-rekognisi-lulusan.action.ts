'use server';

import { rekognisiLulusanSchema } from '@shared/schemas/kriteria-2/rekognisi-lulusan.schema';
import type { ActionResult } from '@shared/types/action-result.type';
import { requireActorCapability } from '../../../auth/require-actor-capability';
import { saveEntry } from '../../../lkps/workflow/save-entry';
import type { SaveEntryResult } from '../../../lkps/workflow/save-entry';
import { DomainError } from '../../../shared/domain-error';
import { runAction } from '../../../shared/run-action';
import { rekognisiTahunTable } from '../../../db/tables/rekognisi-tahun.table';
import { saveYearValues } from '../lib/save-year-values';

/**
 * An existing row of Tabel 2.D Rekognisi dan Apresiasi Kompetensi Lulusan. `id` and `rowVersion`
 * are both required: without them `saveEntry` would insert a second row, and without the version
 * an update cannot be made safe (PRD §7.2 rule 5).
 */
export async function updateRekognisiLulusanAction(input: unknown): Promise<ActionResult<SaveEntryResult>> {
  return runAction(async () => {
    const actor = await requireActorCapability('entries.manage_all');
    const data = rekognisiLulusanSchema.parse(input);
    if (!data.id || data.rowVersion === undefined) throw new DomainError('INVALID_INPUT', 'Entri yang diubah wajib menyertakan id dan versi.');

    return saveEntry({
      user: actor,
      entityType: 'rekognisi',
      intent: data.intent,
      id: data.id,
      rowVersion: data.rowVersion,
      values: { sumberId: data.sumberId, sumberCustom: data.sumberCustom, jenisPengakuan: data.jenisPengakuan },
      children: (tx, rekognisiId) => saveYearValues(tx, rekognisiTahunTable, 'rekognisiId', rekognisiId, data.years),
      evidence: { bukti: data.buktiFileIds },
      warningNotes: data.warningNotes,
    });
  });
}
