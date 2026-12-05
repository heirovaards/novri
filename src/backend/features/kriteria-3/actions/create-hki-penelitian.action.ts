'use server';

import { hkiPenelitianSchema } from '@shared/schemas/kriteria-3/hki-penelitian.schema';
import type { ActionResult } from '@shared/types/action-result.type';
import { requireActorCapability } from '../../../auth/require-actor-capability';
import { saveEntry } from '../../../lkps/workflow/save-entry';
import type { SaveEntryResult } from '../../../lkps/workflow/save-entry';
import { runAction } from '../../../shared/run-action';

/**
 * A new row of Tabel 3.C.3 Perolehan HKI (Granted) (PRD §8.26) — type E, year = one of TS-2..TS,
 * owner DTPR, evidence: required. `kind: 'penelitian'` is set here, never taken from the client:
 * this action is this screen's only write path, and `hki`'s PkM side (4.C.3) is Phase 13's own
 * `createHkiPkmAction`.
 *
 * Gated on `entries.manage_own`, the same reasoning `createEwmpAction`/`createPublikasiAction`
 * document. No `assertPeriodOpen` call of its own: `academicYearId` is sent by the client, and
 * `saveEntry` already runs the real period-open check as its first step.
 */
export async function createHkiPenelitianAction(input: unknown): Promise<ActionResult<SaveEntryResult>> {
  return runAction(async () => {
    const actor = await requireActorCapability('entries.manage_own');
    const data = hkiPenelitianSchema.parse(input);

    return saveEntry({
      user: actor,
      entityType: 'hki',
      intent: data.intent,
      ownerDosenId: data.dosenId,
      values: {
        kind: 'penelitian',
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
