'use server';

import { hkiPkmSchema } from '@shared/schemas/kriteria-4/hki-pkm.schema';
import type { ActionResult } from '@shared/types/action-result.type';
import { requireActorCapability } from '../../../auth/require-actor-capability';
import { saveEntry } from '../../../lkps/workflow/save-entry';
import type { SaveEntryResult } from '../../../lkps/workflow/save-entry';
import { DomainError } from '../../../shared/domain-error';
import { runAction } from '../../../shared/run-action';

/**
 * An existing row of Tabel 4.C.3 (PRD §8.31). `id` and `rowVersion` are both required, the same
 * reasoning `updateHkiPenelitianAction` documents. `kind` is not accepted from the client here
 * either — this action only ever touches the `'pkm'` side, so it is resent unconditionally.
 */
export async function updateHkiPkmAction(input: unknown): Promise<ActionResult<SaveEntryResult>> {
  return runAction(async () => {
    const actor = await requireActorCapability('entries.manage_all');
    const data = hkiPkmSchema.parse(input);
    if (!data.id || data.rowVersion === undefined) throw new DomainError('INVALID_INPUT', 'Entri yang diubah wajib menyertakan id dan versi.');

    return saveEntry({
      user: actor,
      entityType: 'hki',
      intent: data.intent,
      id: data.id,
      rowVersion: data.rowVersion,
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
