'use server';

import { kerjasamaPenelitianSchema } from '@shared/schemas/kriteria-3/kerjasama-penelitian.schema';
import type { ActionResult } from '@shared/types/action-result.type';
import { requireActorCapability } from '../../../auth/require-actor-capability';
import { saveEntry } from '../../../lkps/workflow/save-entry';
import type { SaveEntryResult } from '../../../lkps/workflow/save-entry';
import { runAction } from '../../../shared/run-action';
import { saveKerjasamaDana } from '../../tridharma/lib/save-kerjasama-dana';

/**
 * A new row of Tabel 3.C.1 Kerjasama Penelitian (PRD §8.24) — type E, `year_values`, owner DTPR
 * (creator's own Dosen) or Prodi, evidence: required.
 *
 * `kind: 'penelitian'` is fixed here, never taken from the client, which is what keeps this
 * action from ever writing a Tabel 4.C.1 Kerjasama PkM row — the same split `createSumberDanaAction`
 * uses for `dana.kind`.
 *
 * `ownerDosenId: data.dosenId ?? null` is passed through unchanged: under `kerjasama.ownerMode:
 * 'dosen_or_prodi'` any role may claim any Dosen as owner or leave it `null` for a Prodi-owned
 * row. Gated on `entries.manage_all`, which every role holds under PRD §5 D-21.
 */
export async function createKerjasamaPenelitianAction(input: unknown): Promise<ActionResult<SaveEntryResult>> {
  return runAction(async () => {
    const actor = await requireActorCapability('entries.manage_all');
    const data = kerjasamaPenelitianSchema.parse(input);

    return saveEntry({
      user: actor,
      entityType: 'kerjasama',
      intent: data.intent,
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
