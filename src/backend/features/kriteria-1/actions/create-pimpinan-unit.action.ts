'use server';

import { pimpinanUnitSchema } from '@shared/schemas/kriteria-1/pimpinan-unit.schema';
import type { ActionResult } from '@shared/types/action-result.type';
import { requireActorCapability } from '../../../auth/require-actor-capability';
import { db } from '../../../db/client';
import { saveEntry } from '../../../lkps/workflow/save-entry';
import type { SaveEntryResult } from '../../../lkps/workflow/save-entry';
import { getCurrentProdiId } from '../../../shared/get-current-prodi-id';
import { runAction } from '../../../shared/run-action';
import { assertPeriodOpen } from '../../period/lib/assert-period-open';

/**
 * A new row of Tabel 1.A.1 Pimpinan dan Tupoksi UPPS dan PS (PRD §8.5) — type E, period-scoped,
 * owner Prodi.
 *
 * `pimpinan_unit.ownerMode` is `'prodi'`, so only `entries.manage_all` (Kaprodi, Admin Prodi) may
 * write it — a DTPR's `entries.manage_own` can never satisfy `assertEntryAccess` for a prodi-owned
 * entity, even though `saveEntry` would otherwise accept the call.
 *
 * `id` and `rowVersion` are ignored even when the client sends them: creating is an insert, and
 * `updatePimpinanUnitAction` is the only path that may touch an existing row.
 */
export async function createPimpinanUnitAction(input: unknown): Promise<ActionResult<SaveEntryResult>> {
  return runAction(async () => {
    const actor = await requireActorCapability('entries.manage_all');
    const prodiId = await getCurrentProdiId();
    const data = pimpinanUnitSchema.parse(input);

    const period = await assertPeriodOpen(db, prodiId);

    return saveEntry({
      user: actor,
      entityType: 'pimpinan_unit',
      intent: data.intent,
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
