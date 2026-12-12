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
 * an update cannot be made safe (PRD §7.2 rule 5). Gated on `entries.manage_all`, the same
 * reasoning as `createPenelitianAction`: every role holds it under PRD §5 D-21, and
 * `assertEntryAccess` no longer narrows by owner.
 */
export async function updatePenelitianAction(input: unknown): Promise<ActionResult<SaveEntryResult>> {
  return runAction(async () => {
    const actor = await requireActorCapability('entries.manage_all');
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
