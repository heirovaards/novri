'use server';

import { and, eq, isNull } from 'drizzle-orm';
import { dataMahasiswaSchema } from '@shared/schemas/kriteria-2/data-mahasiswa.schema';
import type { ActionResult } from '@shared/types/action-result.type';
import { requireActorCapability } from '../../../auth/require-actor-capability';
import { db } from '../../../db/client';
import { mhsDataTable } from '../../../db/tables/mhs-data.table';
import { saveEntry } from '../../../lkps/workflow/save-entry';
import type { SaveEntryResult } from '../../../lkps/workflow/save-entry';
import { DomainError } from '../../../shared/domain-error';
import { getCurrentProdiId } from '../../../shared/get-current-prodi-id';
import { runAction } from '../../../shared/run-action';

/**
 * Tabel 2.A.1 Data Mahasiswa (PRD §8.11) — type Y, TS-3..TS, one row per `(prodi,
 * academic_year)`, so this one action both creates and updates it, mirroring
 * `saveIdentitasPengusulAction`'s upsert-by-key shape.
 *
 * `mhs_data.ownerMode` is `'prodi'`, so only `entries.manage_all` (Kaprodi, Admin Prodi) may
 * write it, matching `createKualifikasiTendikAction`'s precedent for a prodi-owned year-anchored
 * entity — a DTPR's `entries.manage_own` can never satisfy `assertEntryAccess` for a prodi-owned
 * row anyway.
 *
 * Unlike `saveIdentitasPengusulAction`, this needs no `assertPeriodOpen` call of its own: the
 * race-guard lookup below is keyed on `academicYearId` directly (`mhs_data`'s unique index), not
 * on a period id, and `saveEntry` already runs the real period-open check as its own first step.
 */
export async function saveDataMahasiswaAction(input: unknown): Promise<ActionResult<SaveEntryResult>> {
  return runAction(async () => {
    const actor = await requireActorCapability('entries.manage_all');
    const prodiId = await getCurrentProdiId();
    const data = dataMahasiswaSchema.parse(input);

    // A card opened before its year's row existed carries no id and would insert a second one,
    // which `mhs_data_prodi_academic_year_key` refuses in Postgres. Answering CONFLICT asks for
    // the reload a stale `rowVersion` would have asked for.
    if (!data.id) {
      const [existing] = await db
        .select({ id: mhsDataTable.id })
        .from(mhsDataTable)
        .where(and(eq(mhsDataTable.prodiId, prodiId), eq(mhsDataTable.academicYearId, data.academicYearId), isNull(mhsDataTable.deletedAt)))
        .limit(1);
      if (existing) throw new DomainError('CONFLICT', 'Data telah diubah oleh pengguna lain. Muat ulang untuk melihat versi terbaru.');
    }

    const { id, rowVersion, intent, warningNotes, buktiFileIds, ...values } = data;

    return saveEntry({
      user: actor,
      entityType: 'mhs_data',
      intent,
      id,
      rowVersion,
      values,
      evidence: { bukti: buktiFileIds },
      warningNotes,
    });
  });
}
