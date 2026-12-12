'use server';

import { ewmpSchema } from '@shared/schemas/kriteria-1/ewmp.schema';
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
 * An existing row of Tabel 1.A.4 (PRD §8.8).
 *
 * `id` and `rowVersion` are both required: without them `saveEntry` would insert a second row
 * rather than update this one, and without the version an update cannot be made safe (PRD §7.2
 * rule 5). Gated on `entries.manage_all`, the same reasoning as `createEwmpAction`: every role
 * holds it under PRD §5 D-21, and `assertEntryAccess` no longer narrows by owner.
 */
export async function updateEwmpAction(input: unknown): Promise<ActionResult<SaveEntryResult>> {
  return runAction(async () => {
    const actor = await requireActorCapability('entries.manage_all');
    const prodiId = await getCurrentProdiId();
    const data = ewmpSchema.parse(input);
    if (!data.id || data.rowVersion === undefined) throw new DomainError('INVALID_INPUT', 'Entri yang diubah wajib menyertakan id dan versi.');

    const period = await assertPeriodOpen(db, prodiId);

    return saveEntry({
      user: actor,
      entityType: 'ewmp',
      intent: data.intent,
      id: data.id,
      rowVersion: data.rowVersion,
      ownerDosenId: data.dosenId,
      values: {
        dosenId: data.dosenId,
        academicYearId: period.ts.id,
        sksPsSendiri: data.sksPsSendiri,
        sksPsLainPtSendiri: data.sksPsLainPtSendiri,
        sksPtLain: data.sksPtLain,
        sksPenelitian: data.sksPenelitian,
        sksPkm: data.sksPkm,
        sksManPtSendiri: data.sksManPtSendiri,
        sksManPtLain: data.sksManPtLain,
      },
      evidence: { bukti: data.buktiFileIds },
      warningNotes: data.warningNotes,
    });
  });
}
