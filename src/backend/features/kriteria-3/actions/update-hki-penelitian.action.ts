'use server';

import { hkiPenelitianSchema } from '@shared/schemas/kriteria-3/hki-penelitian.schema';
import type { ActionResult } from '@shared/types/action-result.type';
import { requireActorCapability } from '../../../auth/require-actor-capability';
import { saveEntry } from '../../../lkps/workflow/save-entry';
import type { SaveEntryResult } from '../../../lkps/workflow/save-entry';
import { DomainError } from '../../../shared/domain-error';
import { runAction } from '../../../shared/run-action';

/**
 * An existing row of Tabel 3.C.3 (PRD §8.26). `id` and `rowVersion` are both required, the same
 * reasoning `updateEwmpAction` documents (PRD §7.2 rule 5). `kind` is not accepted from the
 * client here either — this action only ever touches the `'penelitian'` side, so it is resent
 * unconditionally rather than read back from `data`.
 */
export async function updateHkiPenelitianAction(input: unknown): Promise<ActionResult<SaveEntryResult>> {
  return runAction(async () => {
    const actor = await requireActorCapability('entries.manage_all');
    const data = hkiPenelitianSchema.parse(input);
    if (!data.id || data.rowVersion === undefined) throw new DomainError('INVALID_INPUT', 'Entri yang diubah wajib menyertakan id dan versi.');

    return saveEntry({
      user: actor,
      entityType: 'hki',
      intent: data.intent,
      id: data.id,
      rowVersion: data.rowVersion,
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
