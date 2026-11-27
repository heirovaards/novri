'use server';

import { programStudiUppsSchema } from '@shared/schemas/identitas/program-studi-upps.schema';
import type { ActionResult } from '@shared/types/action-result.type';
import { requireActorCapability } from '../../../auth/require-actor-capability';
import { db } from '../../../db/client';
import { saveEntry } from '../../../lkps/workflow/save-entry';
import type { SaveEntryResult } from '../../../lkps/workflow/save-entry';
import { getCurrentProdiId } from '../../../shared/get-current-prodi-id';
import { runAction } from '../../../shared/run-action';
import { assertPeriodOpen } from '../../period/lib/assert-period-open';
import { assertSingleSelfProgram } from '../lib/assert-single-self-program';
import { resolveJumlahMahasiswaTs } from '../lib/resolve-jumlah-mahasiswa-ts';

/**
 * A new row of Daftar Program Studi di UPPS (PRD §8.2, FR-07.2) — type E, period-scoped.
 *
 * `id` and `rowVersion` are ignored even when the client sends them: creating is an insert, and
 * `updateProgramStudiUppsAction` is the only path that may touch an existing row.
 */
export async function createProgramStudiUppsAction(input: unknown): Promise<ActionResult<SaveEntryResult>> {
  return runAction(async () => {
    const actor = await requireActorCapability('entries.manage_all');
    const prodiId = await getCurrentProdiId();
    const data = programStudiUppsSchema.parse(input);

    const period = await assertPeriodOpen(db, prodiId);
    await assertSingleSelfProgram({ periodId: period.id, isSelf: data.isSelf });

    // The flagged row's student count is derived, never typed (PRD §8.2).
    const jumlahMahasiswaTs = data.isSelf ? await resolveJumlahMahasiswaTs(db, prodiId, period.ts.id) : data.jumlahMahasiswaTs;

    return saveEntry({
      user: actor,
      entityType: 'upps_program',
      intent: data.intent,
      values: {
        periodId: period.id,
        jenisProgram: data.jenisProgram,
        namaPs: data.namaPs,
        peringkatId: data.peringkatId,
        skNomor: data.skNomor,
        skTanggal: data.skTanggal,
        tanggalKadaluarsa: data.tanggalKadaluarsa,
        isSelf: data.isSelf,
        jumlahMahasiswaTs,
      },
      warningNotes: data.warningNotes,
    });
  });
}
