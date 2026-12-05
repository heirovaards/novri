'use server';

import { publikasiSchema } from '@shared/schemas/kriteria-3/publikasi.schema';
import type { ActionResult } from '@shared/types/action-result.type';
import { requireActorCapability } from '../../../auth/require-actor-capability';
import { saveEntry } from '../../../lkps/workflow/save-entry';
import type { SaveEntryResult } from '../../../lkps/workflow/save-entry';
import { DomainError } from '../../../shared/domain-error';
import { runAction } from '../../../shared/run-action';

/**
 * An existing row of Tabel 3.C.2 (PRD §8.25). `id` and `rowVersion` are both required, the same
 * reasoning `updateEwmpAction` documents (PRD §7.2 rule 5) — gated on `entries.manage_own`,
 * tightened by `saveEntry`'s own `assertEntryAccess`.
 */
export async function updatePublikasiAction(input: unknown): Promise<ActionResult<SaveEntryResult>> {
  return runAction(async () => {
    const actor = await requireActorCapability('entries.manage_own');
    const data = publikasiSchema.parse(input);
    if (!data.id || data.rowVersion === undefined) throw new DomainError('INVALID_INPUT', 'Entri yang diubah wajib menyertakan id dan versi.');

    return saveEntry({
      user: actor,
      entityType: 'publikasi',
      intent: data.intent,
      id: data.id,
      rowVersion: data.rowVersion,
      ownerDosenId: data.dosenId,
      values: {
        dosenId: data.dosenId,
        judul: data.judul,
        jenis: data.jenis,
        academicYearId: data.academicYearId,
        tridharmaId: data.tridharmaId,
        urlDoi: data.urlDoi,
      },
      evidence: { bukti: data.buktiFileIds },
      warningNotes: data.warningNotes,
    });
  });
}
