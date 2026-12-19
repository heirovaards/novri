'use server';

import { penelitianSchema } from '@shared/schemas/kriteria-3/penelitian.schema';
import type { ActionResult } from '@shared/types/action-result.type';
import { requireActorCapability } from '../../../auth/require-actor-capability';
import { saveTridharmaChildren } from '../../tridharma/lib/save-tridharma-children';
import { saveEntry } from '../../../lkps/workflow/save-entry';
import type { SaveEntryResult } from '../../../lkps/workflow/save-entry';
import { runAction } from '../../../shared/run-action';

/**
 * A new row of Tabel 3.A.2 Penelitian DTPR, Hibah dan Pembiayaan Penelitian (PRD §8.22) — type E,
 * `year_values`, owner DTPR (Ketua), evidence: required.
 *
 * Gated on `entries.manage_all`, which every role holds under PRD §5 D-21, mirroring `createEwmpAction`.
 * `assertEntryAccess` no longer narrows by owner, so any role may claim any Dosen as Ketua.
 *
 * `ownerDosenId: data.ketuaDosenId` is the generic workflow owner column every `workflowColumns()`
 * table carries (`owner_dosen_id`) — `tridharma` has no domain `dosenId` field of its own; Ketua
 * lives in the child `tridharma_dosen` row `saveTridharmaChildren` writes, the same split
 * `assertEntryAccess` reads for every `ownerMode: 'dosen'` entity.
 *
 * `kind: 'penelitian'` is fixed here, never taken from the client — the same row shape also backs
 * Tabel 4.A.2 PkM (Phase 13) through `createPkmAction`, which will fix it to `'pkm'` instead.
 */
export async function createPenelitianAction(input: unknown): Promise<ActionResult<SaveEntryResult>> {
  return runAction(async () => {
    const actor = await requireActorCapability('entries.manage_all');
    const data = penelitianSchema.parse(input);

    return saveEntry({
      user: actor,
      entityType: 'tridharma',
      intent: data.intent,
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
