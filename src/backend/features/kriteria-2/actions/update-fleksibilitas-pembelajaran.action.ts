'use server';

import { fleksibilitasPembelajaranSchema } from '@shared/schemas/kriteria-2/fleksibilitas-pembelajaran.schema';
import type { ActionResult } from '@shared/types/action-result.type';
import { requireActorCapability } from '../../../auth/require-actor-capability';
import { saveEntry } from '../../../lkps/workflow/save-entry';
import type { SaveEntryResult } from '../../../lkps/workflow/save-entry';
import { DomainError } from '../../../shared/domain-error';
import { runAction } from '../../../shared/run-action';
import { fleksibilitasTahunTable } from '../../../db/tables/fleksibilitas-tahun.table';
import { saveYearValues } from '../lib/save-year-values';

/**
 * An existing row of Tabel 2.C Fleksibilitas Dalam Proses Pembelajaran (PRD §8.19). `id` and
 * `rowVersion` are both required: without them `saveEntry` would insert a second row, and without
 * the version an update cannot be made safe (PRD §7.2 rule 5).
 */
export async function updateFleksibilitasPembelajaranAction(input: unknown): Promise<ActionResult<SaveEntryResult>> {
  return runAction(async () => {
    const actor = await requireActorCapability('entries.manage_all');
    const data = fleksibilitasPembelajaranSchema.parse(input);
    if (!data.id || data.rowVersion === undefined) throw new DomainError('INVALID_INPUT', 'Entri yang diubah wajib menyertakan id dan versi.');

    return saveEntry({
      user: actor,
      entityType: 'fleksibilitas',
      intent: data.intent,
      id: data.id,
      rowVersion: data.rowVersion,
      values: { bentukId: data.bentukId, labelCustom: data.labelCustom },
      children: (tx, fleksibilitasId) => saveYearValues(tx, fleksibilitasTahunTable, 'fleksibilitasId', fleksibilitasId, data.years),
      evidence: { bukti: data.buktiFileIds },
      warningNotes: data.warningNotes,
    });
  });
}
