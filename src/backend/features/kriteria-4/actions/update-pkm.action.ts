'use server';

import { eq } from 'drizzle-orm';
import { pkmSchema } from '@shared/schemas/kriteria-4/pkm.schema';
import type { ActionResult } from '@shared/types/action-result.type';
import type { db } from '../../../db/client';
import { diseminasiTable } from '../../../db/tables/diseminasi.table';
import { requireActorCapability } from '../../../auth/require-actor-capability';
import { saveTridharmaChildren } from '../../tridharma/lib/save-tridharma-children';
import { saveEntry } from '../../../lkps/workflow/save-entry';
import type { SaveEntryResult } from '../../../lkps/workflow/save-entry';
import { DomainError } from '../../../shared/domain-error';
import { runAction } from '../../../shared/run-action';

type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];

/**
 * A Diseminasi's owner always follows its linked PkM's current Ketua (PRD §8.30), so re-pointing
 * a PkM's Ketua must move every Diseminasi row linked to it along with it. Kept local and
 * unexported — one line of real logic, not its own file — rather than folded into
 * `saveTridharmaChildren`, which is shared with 3.A.2 Penelitian (no Diseminasi concept at all);
 * changing that shared helper would risk a behaviour change for `kind: 'penelitian'` call sites.
 */
async function cascadeDiseminasiOwner(tx: Tx, tridharmaId: string, ketuaDosenId: string): Promise<void> {
  await tx.update(diseminasiTable).set({ ownerDosenId: ketuaDosenId }).where(eq(diseminasiTable.tridharmaId, tridharmaId));
}

/**
 * An existing row of Tabel 4.A.2 (PRD §8.28). `id` and `rowVersion` are both required: without
 * them `saveEntry` would insert a second row rather than update this one, and without the version
 * an update cannot be made safe (PRD §7.2 rule 5). Gated on `entries.manage_own`, the same
 * reasoning as `createPkmAction` — `saveEntry`'s `assertEntryAccess` refuses a DTPR who is not
 * this row's own Ketua, and refuses anyone trying to re-point the Ketua at a Dosen they do not
 * hold `entries.manage_all` over.
 */
export async function updatePkmAction(input: unknown): Promise<ActionResult<SaveEntryResult>> {
  return runAction(async () => {
    const actor = await requireActorCapability('entries.manage_own');
    const data = pkmSchema.parse(input);
    if (!data.id || data.rowVersion === undefined) throw new DomainError('INVALID_INPUT', 'Entri yang diubah wajib menyertakan id dan versi.');

    return saveEntry({
      user: actor,
      entityType: 'tridharma',
      intent: data.intent,
      id: data.id,
      rowVersion: data.rowVersion,
      ownerDosenId: data.ketuaDosenId,
      values: {
        kind: 'pkm',
        judul: data.judul,
        jenisHibahId: data.jenisHibahId,
        sumberLingkup: data.sumberLingkup,
        durasiTahun: data.durasiTahun,
      },
      children: async (tx, tridharmaId) => {
        await saveTridharmaChildren(tx, tridharmaId, {
          ketuaDosenId: data.ketuaDosenId,
          anggotaDosenIds: data.anggotaDosenIds,
          mahasiswaIds: data.mahasiswaIds,
          pendanaan: data.pendanaan,
        });
        await cascadeDiseminasiOwner(tx, tridharmaId, data.ketuaDosenId);
      },
      evidence: { bukti: data.buktiFileIds },
      warningNotes: data.warningNotes,
    });
  });
}
