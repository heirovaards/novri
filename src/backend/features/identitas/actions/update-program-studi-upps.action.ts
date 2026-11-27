'use server';

import { programStudiUppsSchema } from '@shared/schemas/identitas/program-studi-upps.schema';
import type { ActionResult } from '@shared/types/action-result.type';
import { requireActorCapability } from '../../../auth/require-actor-capability';
import { db } from '../../../db/client';
import { saveEntry } from '../../../lkps/workflow/save-entry';
import type { SaveEntryResult } from '../../../lkps/workflow/save-entry';
import { DomainError } from '../../../shared/domain-error';
import { getCurrentProdiId } from '../../../shared/get-current-prodi-id';
import { runAction } from '../../../shared/run-action';
import { assertPeriodOpen } from '../../period/lib/assert-period-open';
import { assertSingleSelfProgram } from '../lib/assert-single-self-program';
import { resolveJumlahMahasiswaTs } from '../lib/resolve-jumlah-mahasiswa-ts';

/**
 * An existing row of Daftar Program Studi di UPPS (PRD §8.2, FR-07.2).
 *
 * `id` and `rowVersion` are both required: without them `saveEntry` would insert a second row
 * rather than update this one, and without the version an update cannot be made safe (PRD §7.2
 * rule 5).
 */
export async function updateProgramStudiUppsAction(input: unknown): Promise<ActionResult<SaveEntryResult>> {
  return runAction(async () => {
    const actor = await requireActorCapability('entries.manage_all');
    const prodiId = await getCurrentProdiId();
    const data = programStudiUppsSchema.parse(input);
    if (!data.id || data.rowVersion === undefined) throw new DomainError('INVALID_INPUT', 'Entri yang diubah wajib menyertakan id dan versi.');

    const period = await assertPeriodOpen(db, prodiId);
    await assertSingleSelfProgram({ periodId: period.id, isSelf: data.isSelf, excludeId: data.id });

    const jumlahMahasiswaTs = data.isSelf ? await resolveJumlahMahasiswaTs(db, prodiId, period.ts.id) : data.jumlahMahasiswaTs;

    return saveEntry({
      user: actor,
      entityType: 'upps_program',
      intent: data.intent,
      id: data.id,
      rowVersion: data.rowVersion,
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
