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
 * A new row of Tabel 4.C.2 Diseminasi Hasil PkM (PRD §8.30) — type E, year = one of TS-2..TS,
 * owner DTPR (the linked PkM's current Ketua, never entered on this form at all).
 *
 * `getTridharmaKetua` resolves the owner with a plain pre-transaction `db` read, before `saveEntry`
 * is called at all: `saveEntry`'s `assertEntryAccess` (step 2) runs before any `children` callback
 * (step 4) could look anything up from inside the transaction. A PkM id with no Ketua row
 * (impossible through the UI, since `saveTridharmaChildren` always writes exactly one `peran:
 * 'ketua'` row, but not guaranteed by the foreign key alone) throws `NOT_FOUND` rather than
 * creating an unowned row.
 */
export async function createDiseminasiPkmAction(input: unknown): Promise<ActionResult<SaveEntryResult>> {
  return runAction(async () => {
    const actor = await requireActorCapability('entries.manage_all');
    const prodiId = await getCurrentProdiId();
    const data = diseminasiPkmSchema.parse(input);

    await assertPeriodOpen(db, prodiId);

    const ownerDosenId = await getTridharmaKetua(db, data.tridharmaId);
    if (!ownerDosenId) throw new DomainError('NOT_FOUND', 'PkM yang dipilih tidak memiliki Ketua.');

    return saveEntry({
      user: actor,
      entityType: 'diseminasi',
      intent: data.intent,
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
