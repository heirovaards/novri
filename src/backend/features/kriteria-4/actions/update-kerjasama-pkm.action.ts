'use server';

import { kerjasamaPkmSchema } from '@shared/schemas/kriteria-4/kerjasama-pkm.schema';
import type { ActionResult } from '@shared/types/action-result.type';
import { requireActorCapability } from '../../../auth/require-actor-capability';
import { saveEntry } from '../../../lkps/workflow/save-entry';
import type { SaveEntryResult } from '../../../lkps/workflow/save-entry';
import { DomainError } from '../../../shared/domain-error';
import { runAction } from '../../../shared/run-action';
import { saveKerjasamaDana } from '../../tridharma/lib/save-kerjasama-dana';

/**
 * An existing row of Tabel 4.C.1 Kerjasama PkM (PRD §8.29). `id` and `rowVersion` are both
 * required, the same reasoning `updateKerjasamaPenelitianAction` documents. `kind: 'pkm'` is
 * resent unconditionally, never taken from the client, same as the create action.
 */
export async function updateKerjasamaPkmAction(input: unknown): Promise<ActionResult<SaveEntryResult>> {
  return runAction(async () => {
    const actor = await requireActorCapability('entries.manage_all');
    const data = kerjasamaPkmSchema.parse(input);
    if (!data.id || data.rowVersion === undefined) throw new DomainError('INVALID_INPUT', 'Entri yang diubah wajib menyertakan id dan versi.');

    return saveEntry({
      user: actor,
      entityType: 'kerjasama',
      intent: data.intent,
      id: data.id,
      rowVersion: data.rowVersion,
      ownerDosenId: data.dosenId,
      values: {
        kind: 'pkm',
        judul: data.judul,
        mitraId: data.mitraId,
        sumberLingkup: data.sumberLingkup,
        durasiTahun: data.durasiTahun,
      },
      children: (tx, kerjasamaId) => saveKerjasamaDana(tx, kerjasamaId, data.pendanaan),
      evidence: { bukti: data.buktiFileIds },
      warningNotes: data.warningNotes,
    });
  });
}
