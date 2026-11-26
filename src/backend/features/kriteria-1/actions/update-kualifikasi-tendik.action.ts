'use server';

import { kualifikasiTendikSchema } from '@shared/schemas/kriteria-1/kualifikasi-tendik.schema';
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
 * An existing row of Tabel 1.A.5 Kualifikasi Tenaga Kependidikan (PRD §8.9).
 *
 * `id` and `rowVersion` are both required: without them `saveEntry` would insert a second row
 * rather than update this one, and without the version an update cannot be made safe (PRD §7.2
 * rule 5). `academicYearId` is re-pinned to the active period's TS year on every save, the same
 * as the create action, so the row can never drift to a year the form never offered.
 */
export async function updateKualifikasiTendikAction(input: unknown): Promise<ActionResult<SaveEntryResult>> {
  return runAction(async () => {
    const actor = await requireActorCapability('entries.manage_all');
    const prodiId = await getCurrentProdiId();
    const data = kualifikasiTendikSchema.parse(input);
    if (!data.id || data.rowVersion === undefined) throw new DomainError('INVALID_INPUT', 'Entri yang diubah wajib menyertakan id dan versi.');

    const period = await assertPeriodOpen(db, prodiId);

    return saveEntry({
      user: actor,
      entityType: 'tendik_kualifikasi',
      intent: data.intent,
      id: data.id,
      rowVersion: data.rowVersion,
      values: {
        academicYearId: period.ts.id,
        jenisId: data.jenisId,
        nS3: data.nS3,
        nS2: data.nS2,
        nS1: data.nS1,
        nD4: data.nD4,
        nD3: data.nD3,
        nD2: data.nD2,
        nD1: data.nD1,
        nSma: data.nSma,
        unitKerja: data.unitKerja,
      },
      evidence: { bukti: data.buktiFileIds },
      warningNotes: data.warningNotes,
    });
  });
}
