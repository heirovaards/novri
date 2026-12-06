'use server';

import { pkmSchema } from '@shared/schemas/kriteria-4/pkm.schema';
import type { ActionResult } from '@shared/types/action-result.type';
import { requireActorCapability } from '../../../auth/require-actor-capability';
import { saveTridharmaChildren } from '../../tridharma/lib/save-tridharma-children';
import { saveEntry } from '../../../lkps/workflow/save-entry';
import type { SaveEntryResult } from '../../../lkps/workflow/save-entry';
import { runAction } from '../../../shared/run-action';

/**
 * A new row of Tabel 4.A.2 PkM DTPR, Hibah dan Pembiayaan PkM (PRD §8.28) — type E,
 * `year_values`, owner DTPR (Ketua), evidence: required. The `penelitian`-kind twin of this
 * action is `createPenelitianAction`; only `kind` differs, fixed here, never taken from the
 * client, the same way that action fixes `'penelitian'`.
 *
 * `tridharma.ownerMode` is `'dosen'`, so the gate here is `entries.manage_own` — the lower bar
 * every submitting role holds (Kaprodi, Admin Prodi, DTPR) — not `entries.manage_all`, or a DTPR
 * could never reach this action. `saveEntry`'s own `assertEntryAccess` then tightens: a DTPR may
 * only claim their own Dosen as Ketua, while Kaprodi/Admin Prodi (who separately hold
 * `entries.manage_all`) may claim any Dosen's.
 *
 * A brand-new PkM has no Diseminasi rows yet, so unlike `updatePkmAction` this needs no
 * Ketua-change cascade.
 */
export async function createPkmAction(input: unknown): Promise<ActionResult<SaveEntryResult>> {
  return runAction(async () => {
    const actor = await requireActorCapability('entries.manage_own');
    const data = pkmSchema.parse(input);

    return saveEntry({
      user: actor,
      entityType: 'tridharma',
      intent: data.intent,
      ownerDosenId: data.ketuaDosenId,
      values: {
        kind: 'pkm',
        judul: data.judul,
        jenisHibahId: data.jenisHibahId,
        sumberLingkup: data.sumberLingkup,
        durasiTahun: data.durasiTahun,
      },
      children: (tx, tridharmaId) =>
        saveTridharmaChildren(tx, tridharmaId, {
          ketuaDosenId: data.ketuaDosenId,
          anggotaDosenIds: data.anggotaDosenIds,
          mahasiswaIds: data.mahasiswaIds,
          pendanaan: data.pendanaan,
        }),
      evidence: { bukti: data.buktiFileIds },
      warningNotes: data.warningNotes,
    });
  });
}
