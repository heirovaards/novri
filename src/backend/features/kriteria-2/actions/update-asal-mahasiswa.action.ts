'use server';

import { asalMahasiswaSchema } from '@shared/schemas/kriteria-2/asal-mahasiswa.schema';
import type { ActionResult } from '@shared/types/action-result.type';
import { requireActorCapability } from '../../../auth/require-actor-capability';
import { saveEntry } from '../../../lkps/workflow/save-entry';
import type { SaveEntryResult } from '../../../lkps/workflow/save-entry';
import { DomainError } from '../../../shared/domain-error';
import { runAction } from '../../../shared/run-action';
import { mhsAsalTahunTable } from '../../../db/tables/mhs-asal-tahun.table';
import { saveYearValues } from '../lib/save-year-values';

/**
 * An existing row of Tabel 2.A.2 Keragaman Asal Mahasiswa (PRD §8.12). `id` and `rowVersion` are
 * both required: without them `saveEntry` would insert a second row, and without the version an
 * update cannot be made safe (PRD §7.2 rule 5).
 */
export async function updateAsalMahasiswaAction(input: unknown): Promise<ActionResult<SaveEntryResult>> {
  return runAction(async () => {
    const actor = await requireActorCapability('entries.manage_all');
    const data = asalMahasiswaSchema.parse(input);
    if (!data.id || data.rowVersion === undefined) throw new DomainError('INVALID_INPUT', 'Entri yang diubah wajib menyertakan id dan versi.');

    return saveEntry({
      user: actor,
      entityType: 'mhs_asal',
      intent: data.intent,
      id: data.id,
      rowVersion: data.rowVersion,
      values: { kategori: data.kategori, rincian: data.rincian },
      children: (tx, mhsAsalId) => saveYearValues(tx, mhsAsalTahunTable, 'mhsAsalId', mhsAsalId, data.years),
      evidence: { bukti: data.buktiFileIds },
      warningNotes: data.warningNotes,
    });
  });
}
