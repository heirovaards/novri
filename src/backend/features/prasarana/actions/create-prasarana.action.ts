'use server';

import { prasaranaSchema } from '@shared/schemas/prasarana/prasarana.schema';
import type { ActionResult } from '@shared/types/action-result.type';
import { requireActorCapability } from '../../../auth/require-actor-capability';
import { saveEntry } from '../../../lkps/workflow/save-entry';
import type { SaveEntryResult } from '../../../lkps/workflow/save-entry';
import { runAction } from '../../../shared/run-action';

/**
 * A new Prasarana row (PRD §8.21) — type E, not year-bound, owner Prodi, shared by Tabel 3.A.1,
 * 4.A.1 and 5.2 through its three usage booleans. `entityRegistry.prasarana.tableCodes` reads
 * them to decide which of those tables lists the row; this action writes all three every time,
 * so un-ticking one on an existing row is a plain update, not a delete from that table.
 */
export async function createPrasaranaAction(input: unknown): Promise<ActionResult<SaveEntryResult>> {
  return runAction(async () => {
    const actor = await requireActorCapability('entries.manage_all');
    const data = prasaranaSchema.parse(input);

    return saveEntry({
      user: actor,
      entityType: 'prasarana',
      intent: data.intent,
      values: {
        nama: data.nama,
        dayaTampung: data.dayaTampung,
        luasM2: data.luasM2,
        kepemilikan: data.kepemilikan,
        lisensi: data.lisensi,
        perangkat: data.perangkat,
        usePenelitian: data.usePenelitian,
        usePkm: data.usePkm,
        usePendidikan: data.usePendidikan,
      },
      evidence: { bukti: data.buktiFileIds },
      warningNotes: data.warningNotes,
    });
  });
}
