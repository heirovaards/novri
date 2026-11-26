'use server';

import { penggunaanDanaSchema } from '@shared/schemas/kriteria-1/penggunaan-dana.schema';
import type { ActionResult } from '@shared/types/action-result.type';
import { requireActorCapability } from '../../../auth/require-actor-capability';
import { saveEntry } from '../../../lkps/workflow/save-entry';
import type { SaveEntryResult } from '../../../lkps/workflow/save-entry';
import { DomainError } from '../../../shared/domain-error';
import { runAction } from '../../../shared/run-action';
import { saveDanaTahun } from '../lib/save-dana-tahun';

/**
 * An existing row of Tabel 1.A.3 Penggunaan Dana UPPS/PS (PRD §8.7). `id` and `rowVersion` are
 * both required: without them `saveEntry` would insert a second row, and without the version an
 * update cannot be made safe (PRD §7.2 rule 5).
 */
export async function updatePenggunaanDanaAction(input: unknown): Promise<ActionResult<SaveEntryResult>> {
  return runAction(async () => {
    const actor = await requireActorCapability('entries.manage_all');
    const data = penggunaanDanaSchema.parse(input);
    if (!data.id || data.rowVersion === undefined) throw new DomainError('INVALID_INPUT', 'Entri yang diubah wajib menyertakan id dan versi.');

    return saveEntry({
      user: actor,
      entityType: 'dana',
      intent: data.intent,
      id: data.id,
      rowVersion: data.rowVersion,
      values: { kind: 'penggunaan', kategoriId: data.kategoriId, labelCustom: data.labelCustom },
      children: (tx, danaId) => saveDanaTahun(tx, danaId, data.years),
      evidence: { bukti: data.buktiFileIds },
      warningNotes: data.warningNotes,
    });
  });
}
