'use server';

import { and, eq, isNull } from 'drizzle-orm';
import { kondisiMahasiswaSchema } from '@shared/schemas/kriteria-2/kondisi-mahasiswa.schema';
import type { ActionResult } from '@shared/types/action-result.type';
import { requireActorCapability } from '../../../auth/require-actor-capability';
import { db } from '../../../db/client';
import { mhsKondisiTable } from '../../../db/tables/mhs-kondisi.table';
import { saveEntry } from '../../../lkps/workflow/save-entry';
import type { SaveEntryResult } from '../../../lkps/workflow/save-entry';
import { DomainError } from '../../../shared/domain-error';
import { getCurrentProdiId } from '../../../shared/get-current-prodi-id';
import { runAction } from '../../../shared/run-action';
import { assertPeriodOpen } from '../../period/lib/assert-period-open';

/**
 * Tabel 2.A.3 Kondisi Jumlah Mahasiswa (PRD §8.13) — type Y by cohort, so the period holds at
 * most one row per `cohortYearId` and this one action both creates and updates it, the same shape
 * `saveIdentitasPengusulAction` gives a type S singleton — except the key here is
 * `(periodId, cohortYearId)`, matching `mhs_kondisi_period_cohort_year_key`, not `periodId` alone.
 *
 * Gated on `entries.manage_all`: `mhs_kondisi` is prodi-owned, and `assertEntryAccess` inside
 * `saveEntry` would refuse anyone without it anyway.
 */
export async function saveKondisiMahasiswaAction(input: unknown): Promise<ActionResult<SaveEntryResult>> {
  return runAction(async () => {
    const actor = await requireActorCapability('entries.manage_all');
    const prodiId = await getCurrentProdiId();
    const data = kondisiMahasiswaSchema.parse(input);

    const period = await assertPeriodOpen(db, prodiId);

    // A form opened before the cohort's row existed carries no id and would insert a second one,
    // which `mhs_kondisi_period_cohort_year_key` refuses in Postgres. Answering CONFLICT asks for
    // the reload that a stale `rowVersion` would have asked for.
    if (!data.id) {
      const [existing] = await db
        .select({ id: mhsKondisiTable.id })
        .from(mhsKondisiTable)
        .where(and(eq(mhsKondisiTable.periodId, period.id), eq(mhsKondisiTable.cohortYearId, data.cohortYearId), isNull(mhsKondisiTable.deletedAt)))
        .limit(1);
      if (existing) throw new DomainError('CONFLICT', 'Data telah diubah oleh pengguna lain. Muat ulang untuk melihat versi terbaru.');
    }

    return saveEntry({
      user: actor,
      entityType: 'mhs_kondisi',
      intent: data.intent,
      id: data.id,
      rowVersion: data.rowVersion,
      values: {
        periodId: period.id,
        cohortYearId: data.cohortYearId,
        aktifTs: data.aktifTs,
        lulusTs: data.lulusTs,
        doTs: data.doTs,
      },
      evidence: { bukti: data.buktiFileIds },
      warningNotes: data.warningNotes,
    });
  });
}
