'use server';

import { timPenyusunSchema } from '@shared/schemas/identitas/tim-penyusun.schema';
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
 * An existing member of Identitas Tim Penyusun (PRD §8.3, FR-07.3). `id` and `rowVersion` are both
 * required, as in `updateProgramStudiUppsAction`.
 */
export async function updateTimPenyusunAction(input: unknown): Promise<ActionResult<SaveEntryResult>> {
  return runAction(async () => {
    const actor = await requireActorCapability('entries.manage_all');
    const prodiId = await getCurrentProdiId();
    const data = timPenyusunSchema.parse(input);
    if (!data.id || data.rowVersion === undefined) throw new DomainError('INVALID_INPUT', 'Entri yang diubah wajib menyertakan id dan versi.');

    const period = await assertPeriodOpen(db, prodiId);

    return saveEntry({
      user: actor,
      entityType: 'tim_penyusun',
      intent: data.intent,
      id: data.id,
      rowVersion: data.rowVersion,
      values: {
        periodId: period.id,
        dosenId: data.dosenId,
        nama: data.nama,
        nidn: data.nidn,
        jabatan: data.jabatan,
        tanggalPengisian: data.tanggalPengisian,
        sudahTandaTangan: data.sudahTandaTangan,
      },
      warningNotes: data.warningNotes,
    });
  });
}
