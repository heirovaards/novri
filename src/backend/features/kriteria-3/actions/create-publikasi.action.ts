'use server';

import { publikasiSchema } from '@shared/schemas/kriteria-3/publikasi.schema';
import type { ActionResult } from '@shared/types/action-result.type';
import { requireActorCapability } from '../../../auth/require-actor-capability';
import { saveEntry } from '../../../lkps/workflow/save-entry';
import type { SaveEntryResult } from '../../../lkps/workflow/save-entry';
import { runAction } from '../../../shared/run-action';

/**
 * A new row of Tabel 3.C.2 Publikasi Penelitian (PRD §8.25) — type E, year = one of TS-2..TS,
 * owner DTPR, evidence: required.
 *
 * `publikasi.ownerMode` is `'dosen'`, so the gate here is `entries.manage_own`, the same
 * reasoning `createEwmpAction` documents — `saveEntry`'s own `assertEntryAccess` then tightens:
 * a DTPR may only claim their own `dosenId` as owner, while Kaprodi/Admin Prodi may claim any
 * Dosen's. Unlike `createEwmpAction`, `academicYearId` is sent by the client rather than set
 * from the active period here (PRD §8.25's own user-picked Tahun Terbit), so no `assertPeriodOpen`
 * call of its own is needed — `saveEntry` already runs the real period-open check as its first
 * step, the same reasoning `saveDataLulusanAction` documents.
 */
export async function createPublikasiAction(input: unknown): Promise<ActionResult<SaveEntryResult>> {
  return runAction(async () => {
    const actor = await requireActorCapability('entries.manage_own');
    const data = publikasiSchema.parse(input);

    return saveEntry({
      user: actor,
      entityType: 'publikasi',
      intent: data.intent,
      ownerDosenId: data.dosenId,
      values: {
        dosenId: data.dosenId,
        judul: data.judul,
        jenis: data.jenis,
        academicYearId: data.academicYearId,
        tridharmaId: data.tridharmaId,
        urlDoi: data.urlDoi,
      },
      evidence: { bukti: data.buktiFileIds },
      warningNotes: data.warningNotes,
    });
  });
}
