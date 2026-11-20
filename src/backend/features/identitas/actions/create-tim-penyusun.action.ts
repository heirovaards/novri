'use server';

import { timPenyusunSchema } from '@shared/schemas/identitas/tim-penyusun.schema';
import type { ActionResult } from '@shared/types/action-result.type';
import { requireActorCapability } from '../../../auth/require-actor-capability';
import { db } from '../../../db/client';
import { saveEntry } from '../../../lkps/workflow/save-entry';
import type { SaveEntryResult } from '../../../lkps/workflow/save-entry';
import { getCurrentProdiId } from '../../../shared/get-current-prodi-id';
import { runAction } from '../../../shared/run-action';
import { assertPeriodOpen } from '../../period/lib/assert-period-open';

/** A new member of Identitas Tim Penyusun (PRD §8.3, FR-07.3) — type E, period-scoped. */
export async function createTimPenyusunAction(input: unknown): Promise<ActionResult<SaveEntryResult>> {
  return runAction(async () => {
    const actor = await requireActorCapability('entries.manage_all');
    const prodiId = await getCurrentProdiId();
    const data = timPenyusunSchema.parse(input);

    const period = await assertPeriodOpen(db, prodiId);

    return saveEntry({
      user: actor,
      entityType: 'tim_penyusun',
      intent: data.intent,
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
