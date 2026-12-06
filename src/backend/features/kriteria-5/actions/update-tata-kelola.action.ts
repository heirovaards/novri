'use server';

import { tataKelolaSchema } from '@shared/schemas/kriteria-5/tata-kelola.schema';
import type { ActionResult } from '@shared/types/action-result.type';
import { requireActorCapability } from '../../../auth/require-actor-capability';
import { db } from '../../../db/client';
import { saveEntry } from '../../../lkps/workflow/save-entry';
import type { SaveEntryResult } from '../../../lkps/workflow/save-entry';
import { DomainError } from '../../../shared/domain-error';
import { getCurrentProdiId } from '../../../shared/get-current-prodi-id';
import { runAction } from '../../../shared/run-action';
import { assertPeriodOpen } from '../../period/lib/assert-period-open';

/** An existing Tabel 5.1 Sistem Tata Kelola row (PRD §8.32). `id` and `rowVersion` are both required. */
export async function updateTataKelolaAction(input: unknown): Promise<ActionResult<SaveEntryResult>> {
  return runAction(async () => {
    const actor = await requireActorCapability('entries.manage_all');
    const prodiId = await getCurrentProdiId();
    const data = tataKelolaSchema.parse(input);
    if (!data.id || data.rowVersion === undefined) throw new DomainError('INVALID_INPUT', 'Entri yang diubah wajib menyertakan id dan versi.');

    const period = await assertPeriodOpen(db, prodiId);

    return saveEntry({
      user: actor,
      entityType: 'tata_kelola',
      intent: data.intent,
      id: data.id,
      rowVersion: data.rowVersion,
      values: {
        periodId: period.id,
        jenisId: data.jenisId,
        jenisCustom: data.jenisCustom,
        namaSistem: data.namaSistem,
        akses: data.akses,
        unitPengelola: data.unitPengelola,
      },
      evidence: { bukti: data.buktiFileIds },
      warningNotes: data.warningNotes,
    });
  });
}
