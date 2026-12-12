'use server';

import { kerjasamaPkmSchema } from '@shared/schemas/kriteria-4/kerjasama-pkm.schema';
import type { ActionResult } from '@shared/types/action-result.type';
import { requireActorCapability } from '../../../auth/require-actor-capability';
import { saveEntry } from '../../../lkps/workflow/save-entry';
import type { SaveEntryResult } from '../../../lkps/workflow/save-entry';
import { runAction } from '../../../shared/run-action';
import { saveKerjasamaDana } from '../../tridharma/lib/save-kerjasama-dana';

/**
 * A new row of Tabel 4.C.1 Kerjasama PkM (PRD §8.29, "identical to §8.24") — type E,
 * `year_values`, owner DTPR (creator's own Dosen) or Prodi, evidence: required. The `kind: 'pkm'`
 * twin of `createKerjasamaPenelitianAction`; only `kind` differs, fixed here, never taken from
 * the client, the same way that action fixes `'penelitian'`.
 *
 * `ownerDosenId: data.dosenId ?? null` is passed through unchanged for both roles — see
 * `createKerjasamaPenelitianAction`'s own doc comment for the full reasoning, which applies here
 * unchanged since `kerjasama.ownerMode` is `'dosen_or_prodi'` regardless of `kind`.
 */
export async function createKerjasamaPkmAction(input: unknown): Promise<ActionResult<SaveEntryResult>> {
  return runAction(async () => {
    const actor = await requireActorCapability('entries.manage_all');
    const data = kerjasamaPkmSchema.parse(input);

    return saveEntry({
      user: actor,
      entityType: 'kerjasama',
      intent: data.intent,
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
