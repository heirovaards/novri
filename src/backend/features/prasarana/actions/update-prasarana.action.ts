'use server';

import { prasaranaSchema } from '@shared/schemas/prasarana/prasarana.schema';
import type { ActionResult } from '@shared/types/action-result.type';
import { requireActorCapability } from '../../../auth/require-actor-capability';
import { saveEntry } from '../../../lkps/workflow/save-entry';
import type { SaveEntryResult } from '../../../lkps/workflow/save-entry';
import { DomainError } from '../../../shared/domain-error';
import { runAction } from '../../../shared/run-action';

/**
 * An existing Prasarana row (PRD §8.21). Editing it from any of the three usage pages (3.A.1,
 * 4.A.1, 5.2) reaches this same action — there is one row, never three.
 */
export async function updatePrasaranaAction(input: unknown): Promise<ActionResult<SaveEntryResult>> {
  return runAction(async () => {
    const actor = await requireActorCapability('entries.manage_all');
    const data = prasaranaSchema.parse(input);
    if (!data.id || data.rowVersion === undefined) throw new DomainError('INVALID_INPUT', 'Entri yang diubah wajib menyertakan id dan versi.');

    return saveEntry({
      user: actor,
      entityType: 'prasarana',
      intent: data.intent,
      id: data.id,
      rowVersion: data.rowVersion,
      values: {
        nama: data.nama,
        dayaTampung: data.dayaTampung,
        luasM2: data.luasM2,
        kepemilikan: data.kepemilikan,
        lisensi: data.lisensi,
        perangkat: data.perangkat,
        usePenelitian: data.usePenelitian,
        usePkm: data.usePkm,
        usePendidikan: data.usePendidikan,
      },
      evidence: { bukti: data.buktiFileIds },
      warningNotes: data.warningNotes,
    });
  });
}
