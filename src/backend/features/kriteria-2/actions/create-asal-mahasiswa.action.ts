'use server';

import { asalMahasiswaSchema } from '@shared/schemas/kriteria-2/asal-mahasiswa.schema';
import type { ActionResult } from '@shared/types/action-result.type';
import { requireActorCapability } from '../../../auth/require-actor-capability';
import { saveEntry } from '../../../lkps/workflow/save-entry';
import type { SaveEntryResult } from '../../../lkps/workflow/save-entry';
import { runAction } from '../../../shared/run-action';
import { mhsAsalTahunTable } from '../../../db/tables/mhs-asal-tahun.table';
import { saveYearValues } from '../lib/save-year-values';

/**
 * A new row of Tabel 2.A.2 Keragaman Asal Mahasiswa (PRD §8.12) — type E, `year_values`, owner
 * Prodi. `mhs_asal.ownerMode` is `'prodi'`, so only `entries.manage_all` (Kaprodi, Admin Prodi)
 * may write it, the same gate `dana`/`spmi_unit`/`tendik_kualifikasi` use.
 */
export async function createAsalMahasiswaAction(input: unknown): Promise<ActionResult<SaveEntryResult>> {
  return runAction(async () => {
    const actor = await requireActorCapability('entries.manage_all');
    const data = asalMahasiswaSchema.parse(input);

    return saveEntry({
      user: actor,
      entityType: 'mhs_asal',
      intent: data.intent,
      values: { kategori: data.kategori, rincian: data.rincian },
      children: (tx, mhsAsalId) => saveYearValues(tx, mhsAsalTahunTable, 'mhsAsalId', mhsAsalId, data.years),
      evidence: { bukti: data.buktiFileIds },
      warningNotes: data.warningNotes,
    });
  });
}
