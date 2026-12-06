'use server';

import { diseminasiPkmSchema } from '@shared/schemas/kriteria-4/diseminasi-pkm.schema';
import type { ActionResult } from '@shared/types/action-result.type';
import { requireActorCapability } from '../../../auth/require-actor-capability';
import { db } from '../../../db/client';
import { saveEntry } from '../../../lkps/workflow/save-entry';
import type { SaveEntryResult } from '../../../lkps/workflow/save-entry';
import { DomainError } from '../../../shared/domain-error';
import { getCurrentProdiId } from '../../../shared/get-current-prodi-id';
import { runAction } from '../../../shared/run-action';
import { assertPeriodOpen } from '../../period/lib/assert-period-open';
import { getTridharmaKetua } from '../../tridharma/lib/get-tridharma-ketua';

/**
 * An existing row of Tabel 4.C.2 (PRD §8.30). `id` and `rowVersion` are both required, same
 * reasoning as `updatePengembanganDtprAction`. The owner is re-resolved from the (possibly
 * changed) picked PkM every time, exactly like `createDiseminasiPkmAction` — this is what picks up
 * the user swapping which PkM this row is linked to, independently of `updatePkmAction`'s own
 * cascade (which keeps an *unchanged* link's owner current when that PkM's Ketua changes).
 */
export async function updateDiseminasiPkmAction(input: unknown): Promise<ActionResult<SaveEntryResult>> {
  return runAction(async () => {
    const actor = await requireActorCapability('entries.manage_own');
    const prodiId = await getCurrentProdiId();
    const data = diseminasiPkmSchema.parse(input);
    if (!data.id || data.rowVersion === undefined) throw new DomainError('INVALID_INPUT', 'Entri yang diubah wajib menyertakan id dan versi.');

    await assertPeriodOpen(db, prodiId);

    const ownerDosenId = await getTridharmaKetua(db, data.tridharmaId);
    if (!ownerDosenId) throw new DomainError('NOT_FOUND', 'PkM yang dipilih tidak memiliki Ketua.');

    return saveEntry({
      user: actor,
      entityType: 'diseminasi',
      intent: data.intent,
      id: data.id,
      rowVersion: data.rowVersion,
      ownerDosenId,
      values: {
        tridharmaId: data.tridharmaId,
        lingkup: data.lingkup,
        academicYearId: data.academicYearId,
        bentuk: data.bentuk,
      },
      evidence: { bukti: data.buktiFileIds },
      warningNotes: data.warningNotes,
    });
  });
}
