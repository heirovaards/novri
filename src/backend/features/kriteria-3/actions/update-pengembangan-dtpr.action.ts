'use server';

import { pengembanganDtprSchema } from '@shared/schemas/kriteria-3/pengembangan-dtpr.schema';
import type { ActionResult } from '@shared/types/action-result.type';
import { requireActorCapability } from '../../../auth/require-actor-capability';
import { db } from '../../../db/client';
import { saveEntry } from '../../../lkps/workflow/save-entry';
import type { SaveEntryResult } from '../../../lkps/workflow/save-entry';
import { DomainError } from '../../../shared/domain-error';
import { getCurrentProdiId } from '../../../shared/get-current-prodi-id';
import { runAction } from '../../../shared/run-action';
import { assertPeriodOpen } from '../../period/lib/assert-period-open';

/**
 * An existing row of Tabel 3.A.3 (PRD §8.23). `id` and `rowVersion` are both required, same
 * reasoning as `updateEwmpAction`. Gated on `entries.manage_all`, which every role holds under PRD §5 D-21.
 */
export async function updatePengembanganDtprAction(input: unknown): Promise<ActionResult<SaveEntryResult>> {
  return runAction(async () => {
    const actor = await requireActorCapability('entries.manage_all');
    const prodiId = await getCurrentProdiId();
    const data = pengembanganDtprSchema.parse(input);
    if (!data.id || data.rowVersion === undefined) throw new DomainError('INVALID_INPUT', 'Entri yang diubah wajib menyertakan id dan versi.');

    await assertPeriodOpen(db, prodiId);

    return saveEntry({
      user: actor,
      entityType: 'pengembangan_dtpr',
      intent: data.intent,
      id: data.id,
      rowVersion: data.rowVersion,
      ownerDosenId: data.dosenId,
      values: {
        dosenId: data.dosenId,
        jenisId: data.jenisId,
        academicYearId: data.academicYearId,
        keterangan: data.keterangan,
      },
      evidence: { bukti: data.buktiFileIds },
      warningNotes: data.warningNotes,
    });
  });
}
