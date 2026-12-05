'use server';

import { pengembanganDtprSchema } from '@shared/schemas/kriteria-3/pengembangan-dtpr.schema';
import type { ActionResult } from '@shared/types/action-result.type';
import { requireActorCapability } from '../../../auth/require-actor-capability';
import { db } from '../../../db/client';
import { saveEntry } from '../../../lkps/workflow/save-entry';
import type { SaveEntryResult } from '../../../lkps/workflow/save-entry';
import { getCurrentProdiId } from '../../../shared/get-current-prodi-id';
import { runAction } from '../../../shared/run-action';
import { assertPeriodOpen } from '../../period/lib/assert-period-open';

/**
 * A new row of Tabel 3.A.3 Pengembangan DTPR di Bidang Penelitian (PRD §8.23) — type E, year =
 * one of TS-2..TS, owner DTPR, evidence: required.
 *
 * `pengembangan_dtpr.ownerMode` is `'dosen'`, so the gate here is `entries.manage_own`, mirroring
 * `createEwmpAction`. Unlike EWMP's `academicYearId` (TS-only, set from the active period),
 * `academicYearId` here is a real user pick (`yearRange: 'ts2_ts'`) sent by the client — V-18
 * checks it falls inside TS-2..TS at save time, the same treatment `publikasi`/`hki` give theirs.
 */
export async function createPengembanganDtprAction(input: unknown): Promise<ActionResult<SaveEntryResult>> {
  return runAction(async () => {
    const actor = await requireActorCapability('entries.manage_own');
    const prodiId = await getCurrentProdiId();
    const data = pengembanganDtprSchema.parse(input);

    await assertPeriodOpen(db, prodiId);

    return saveEntry({
      user: actor,
      entityType: 'pengembangan_dtpr',
      intent: data.intent,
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
