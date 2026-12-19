'use server';

import { kerjasamaPenelitianSchema } from '@shared/schemas/kriteria-3/kerjasama-penelitian.schema';
import type { ActionResult } from '@shared/types/action-result.type';
import { requireActorCapability } from '../../../auth/require-actor-capability';
import { saveEntry } from '../../../lkps/workflow/save-entry';
import type { SaveEntryResult } from '../../../lkps/workflow/save-entry';
import { DomainError } from '../../../shared/domain-error';
import { runAction } from '../../../shared/run-action';
import { saveKerjasamaDana } from '../../tridharma/lib/save-kerjasama-dana';

/**
 * An existing row of Tabel 3.C.1 Kerjasama Penelitian (PRD §8.24).
 *
 * `id` and `rowVersion` are both required, the same reasoning `updateEwmpAction` documents.
 * `ownerDosenId: data.dosenId ?? null` lets a Kaprodi/Admin Prodi reassign "Penanggung Jawab"
 * (including clearing it back to a Prodi-owned row); `saveEntry`'s `assertEntryAccess` refuses a
 * DTPR who is not this row's own owner, and refuses anyone without `entries.manage_all` trying
 * to re-point it at a Dosen they are not.
 */
export async function updateKerjasamaPenelitianAction(input: unknown): Promise<ActionResult<SaveEntryResult>> {
  return runAction(async () => {
    const actor = await requireActorCapability('entries.manage_all');
    const data = kerjasamaPenelitianSchema.parse(input);
    if (!data.id || data.rowVersion === undefined) throw new DomainError('INVALID_INPUT', 'Entri yang diubah wajib menyertakan id dan versi.');

    return saveEntry({
      user: actor,
      entityType: 'kerjasama',
      intent: data.intent,
      id: data.id,
      rowVersion: data.rowVersion,
      ownerDosenId: data.dosenId,
      values: {
        kind: 'penelitian',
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
