'use server';

import { ewmpSchema } from '@shared/schemas/kriteria-1/ewmp.schema';
import type { ActionResult } from '@shared/types/action-result.type';
import { requireActorCapability } from '../../../auth/require-actor-capability';
import { db } from '../../../db/client';
import { saveEntry } from '../../../lkps/workflow/save-entry';
import type { SaveEntryResult } from '../../../lkps/workflow/save-entry';
import { getCurrentProdiId } from '../../../shared/get-current-prodi-id';
import { runAction } from '../../../shared/run-action';
import { assertPeriodOpen } from '../../period/lib/assert-period-open';

/**
 * A new row of Tabel 1.A.4 Rata-rata Beban DTPR per semester (EWMP) pada TS (PRD §8.8) — type E,
 * year = TS, owner DTPR, evidence: optional internal.
 *
 * `ewmp.ownerMode` is `'dosen'`, so the gate here is `entries.manage_own` — the lower bar every
 * submitting role holds (Kaprodi, Admin Prodi, DTPR), mirroring `submit-entry.action.ts` — not
 * `entries.manage_all`, or a DTPR could never reach this action. `saveEntry`'s own
 * `assertEntryAccess` then tightens: a DTPR may only claim their own `dosenId` as owner, while
 * Kaprodi/Admin Prodi (who separately hold `entries.manage_all`) may claim any Dosen's.
 *
 * `ownerDosenId: data.dosenId` is the generic workflow owner column every `workflowColumns()`
 * table carries (`owner_dosen_id`), distinct from the domain field `dosenId` ("Nama DTPR") stored
 * in `values` — the same split `buildOwnershipFilter`/`assertEntryAccess` read for every
 * `ownerMode: 'dosen'` entity.
 *
 * `academicYearId` is set here from the active period rather than taken from the client — the
 * table is TS-only (`yearRange: 'ts'`), the same treatment `kualifikasiTendikSchema`'s action
 * gives it. `id` and `rowVersion` are ignored even when the client sends them: creating is an
 * insert, and `updateEwmpAction` is the only path that may touch an existing row.
 */
export async function createEwmpAction(input: unknown): Promise<ActionResult<SaveEntryResult>> {
  return runAction(async () => {
    const actor = await requireActorCapability('entries.manage_own');
    const prodiId = await getCurrentProdiId();
    const data = ewmpSchema.parse(input);

    const period = await assertPeriodOpen(db, prodiId);

    return saveEntry({
      user: actor,
      entityType: 'ewmp',
      intent: data.intent,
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
