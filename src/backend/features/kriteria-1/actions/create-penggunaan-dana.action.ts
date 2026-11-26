'use server';

import { penggunaanDanaSchema } from '@shared/schemas/kriteria-1/penggunaan-dana.schema';
import type { ActionResult } from '@shared/types/action-result.type';
import { requireActorCapability } from '../../../auth/require-actor-capability';
import { saveEntry } from '../../../lkps/workflow/save-entry';
import type { SaveEntryResult } from '../../../lkps/workflow/save-entry';
import { runAction } from '../../../shared/run-action';
import { saveDanaTahun } from '../lib/save-dana-tahun';

/**
 * A new row of Tabel 1.A.3 Penggunaan Dana UPPS/PS (PRD §8.7) — type E, `year_values`, owner
 * Prodi. `kind: 'penggunaan'` is fixed here, never taken from the client, which is what keeps this
 * action from ever writing a Tabel 1.A.2 row.
 */
export async function createPenggunaanDanaAction(input: unknown): Promise<ActionResult<SaveEntryResult>> {
  return runAction(async () => {
    const actor = await requireActorCapability('entries.manage_all');
    const data = penggunaanDanaSchema.parse(input);

    return saveEntry({
      user: actor,
      entityType: 'dana',
      intent: data.intent,
      values: { kind: 'penggunaan', kategoriId: data.kategoriId, labelCustom: data.labelCustom },
      children: (tx, danaId) => saveDanaTahun(tx, danaId, data.years),
      evidence: { bukti: data.buktiFileIds },
      warningNotes: data.warningNotes,
    });
  });
}
