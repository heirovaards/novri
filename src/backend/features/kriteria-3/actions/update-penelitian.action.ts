'use server';

import { penelitianSchema } from '@shared/schemas/kriteria-3/penelitian.schema';
import type { ActionResult } from '@shared/types/action-result.type';
import { requireActorCapability } from '../../../auth/require-actor-capability';
import { saveTridharmaChildren } from '../../tridharma/lib/save-tridharma-children';
import { saveEntry } from '../../../lkps/workflow/save-entry';
import type { SaveEntryResult } from '../../../lkps/workflow/save-entry';
import { DomainError } from '../../../shared/domain-error';
import { runAction } from '../../../shared/run-action';

/**
 * An existing row of Tabel 3.A.2 (PRD §8.22). `id` and `rowVersion` are both required: without
 * them `saveEntry` would insert a second row rather than update this one, and without the version
 * an update cannot be made safe (PRD §7.2 rule 5). Gated on `entries.manage_own`, the same
 * reasoning as `createPenelitianAction` — `saveEntry`'s `assertEntryAccess` refuses a DTPR who is
 * not this row's own Ketua, and refuses anyone trying to re-point the Ketua at a Dosen they do
 * not hold `entries.manage_all` over.
 */
export async function updatePenelitianAction(input: unknown): Promise<ActionResult<SaveEntryResult>> {
  return runAction(async () => {
    const actor = await requireActorCapability('entries.manage_own');
    const data = penelitianSchema.parse(input);
    if (!data.id || data.rowVersion === undefined) throw new DomainError('INVALID_INPUT', 'Entri yang diubah wajib menyertakan id dan versi.');

    return saveEntry({
      user: actor,
      entityType: 'tridharma',
      intent: data.intent,
      id: data.id,
      rowVersion: data.rowVersion,
      ownerDosenId: data.ketuaDosenId,
      values: {
        kind: 'penelitian',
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
