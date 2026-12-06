'use server';

import { hkiPkmSchema } from '@shared/schemas/kriteria-4/hki-pkm.schema';
import type { ActionResult } from '@shared/types/action-result.type';
import { requireActorCapability } from '../../../auth/require-actor-capability';
import { saveEntry } from '../../../lkps/workflow/save-entry';
import type { SaveEntryResult } from '../../../lkps/workflow/save-entry';
import { runAction } from '../../../shared/run-action';

/**
 * A new row of Tabel 4.C.3 Perolehan HKI PkM (PRD §8.31, "identical to §8.26") — type E, year =
 * one of TS-2..TS, owner DTPR, evidence: required. `kind: 'pkm'` is set here, never taken from
 * the client: this action is this screen's only write path, and `hki`'s Penelitian side (3.C.3)
 * is `createHkiPenelitianAction`'s own.
 *
 * Gated on `entries.manage_own`, the same reasoning `createHkiPenelitianAction` documents.
 */
export async function createHkiPkmAction(input: unknown): Promise<ActionResult<SaveEntryResult>> {
  return runAction(async () => {
    const actor = await requireActorCapability('entries.manage_own');
    const data = hkiPkmSchema.parse(input);

    return saveEntry({
      user: actor,
      entityType: 'hki',
      intent: data.intent,
      ownerDosenId: data.dosenId,
      values: {
        kind: 'pkm',
        judul: data.judul,
        jenisId: data.jenisId,
        dosenId: data.dosenId,
        academicYearId: data.academicYearId,
        tridharmaId: data.tridharmaId,
      },
      evidence: { bukti: data.buktiFileIds },
      warningNotes: data.warningNotes,
    });
  });
}
