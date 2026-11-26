'use server';

import { pimpinanUnitSchema } from '@shared/schemas/kriteria-1/pimpinan-unit.schema';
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
 * An existing row of Tabel 1.A.1 Pimpinan dan Tupoksi UPPS dan PS (PRD §8.5).
 *
 * `id` and `rowVersion` are both required: without them `saveEntry` would insert a second row
 * rather than update this one, and without the version an update cannot be made safe (PRD §7.2
 * rule 5).
 */
export async function updatePimpinanUnitAction(input: unknown): Promise<ActionResult<SaveEntryResult>> {
  return runAction(async () => {
    const actor = await requireActorCapability('entries.manage_all');
    const prodiId = await getCurrentProdiId();
    const data = pimpinanUnitSchema.parse(input);
    if (!data.id || data.rowVersion === undefined) throw new DomainError('INVALID_INPUT', 'Entri yang diubah wajib menyertakan id dan versi.');

    const period = await assertPeriodOpen(db, prodiId);

    return saveEntry({
      user: actor,
      entityType: 'pimpinan_unit',
      intent: data.intent,
      id: data.id,
      rowVersion: data.rowVersion,
      values: {
        periodId: period.id,
        unitKerja: data.unitKerja,
        dosenId: data.dosenId,
        namaKetua: data.namaKetua,
        periodeJabatan: data.periodeJabatan,
        pendidikanTerakhir: data.pendidikanTerakhir,
        jabatanFungsional: data.jabatanFungsional,
        tupoksi: data.tupoksi,
      },
      evidence: { bukti: data.buktiFileIds },
      warningNotes: data.warningNotes,
    });
  });
}
