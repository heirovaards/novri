'use server';

import { and, eq, isNull } from 'drizzle-orm';
import { dataLulusanSchema } from '@shared/schemas/kriteria-2/data-lulusan.schema';
import type { ActionResult } from '@shared/types/action-result.type';
import { requireActorCapability } from '../../../auth/require-actor-capability';
import { db } from '../../../db/client';
import { lulusanTable } from '../../../db/tables/lulusan.table';
import { saveEntry } from '../../../lkps/workflow/save-entry';
import type { SaveEntryResult } from '../../../lkps/workflow/save-entry';
import { DomainError } from '../../../shared/domain-error';
import { getCurrentProdiId } from '../../../shared/get-current-prodi-id';
import { runAction } from '../../../shared/run-action';

/**
 * Data Lulusan (PRD §8.17), feeding Tabel 2.B.4 and Tabel 2.B.5 — one row per `(prodi,
 * academic_year)`, so this one action both creates and updates it, mirroring
 * `saveDataMahasiswaAction`'s upsert-by-key shape.
 *
 * `lulusan.ownerMode` is `'prodi'`, so only `entries.manage_all` (Kaprodi, Admin Prodi) may write
 * it, matching `saveDataMahasiswaAction`'s precedent for a prodi-owned year-anchored entity.
 *
 * No `assertPeriodOpen` call of its own: the race-guard lookup below is keyed on
 * `academicYearId` directly (`lulusan`'s unique index), not on a period id, and `saveEntry`
 * already runs the real period-open check as its own first step.
 */
export async function saveDataLulusanAction(input: unknown): Promise<ActionResult<SaveEntryResult>> {
  return runAction(async () => {
    const actor = await requireActorCapability('entries.manage_all');
    const prodiId = await getCurrentProdiId();
    const data = dataLulusanSchema.parse(input);

    // A card opened before its year's row existed carries no id and would insert a second one,
    // which `lulusan_prodi_academic_year_key` refuses in Postgres. Answering CONFLICT asks for
    // the reload a stale `rowVersion` would have asked for.
    if (!data.id) {
      const [existing] = await db
        .select({ id: lulusanTable.id })
        .from(lulusanTable)
        .where(and(eq(lulusanTable.prodiId, prodiId), eq(lulusanTable.academicYearId, data.academicYearId), isNull(lulusanTable.deletedAt)))
        .limit(1);
      if (existing) throw new DomainError('CONFLICT', 'Data telah diubah oleh pengguna lain. Muat ulang untuk melihat versi terbaru.');
    }

    const { id, rowVersion, intent, warningNotes, buktiFileIds, ...values } = data;

    return saveEntry({
      user: actor,
      entityType: 'lulusan',
      intent,
      id,
      rowVersion,
      values,
      evidence: { bukti: buktiFileIds },
      warningNotes,
    });
  });
}
