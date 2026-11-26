'use server';

import { kualifikasiTendikSchema } from '@shared/schemas/kriteria-1/kualifikasi-tendik.schema';
import type { ActionResult } from '@shared/types/action-result.type';
import { requireActorCapability } from '../../../auth/require-actor-capability';
import { db } from '../../../db/client';
import { saveEntry } from '../../../lkps/workflow/save-entry';
import type { SaveEntryResult } from '../../../lkps/workflow/save-entry';
import { getCurrentProdiId } from '../../../shared/get-current-prodi-id';
import { runAction } from '../../../shared/run-action';
import { assertPeriodOpen } from '../../period/lib/assert-period-open';

/**
 * A new row of Tabel 1.A.5 Kualifikasi Tenaga Kependidikan (PRD §8.9) — type E, year = TS, owner
 * Prodi.
 *
 * `tendik_kualifikasi.ownerMode` is `'prodi'`, so only `entries.manage_all` (Kaprodi, Admin Prodi)
 * may write it — a DTPR's `entries.manage_own` can never satisfy `assertEntryAccess` for a
 * prodi-owned entity, even though `saveEntry` would otherwise accept the call.
 *
 * The table is TS-only (`yearRange: 'ts'`), so `academicYearId` is set here from the active
 * period rather than taken from the client — the same treatment `periodId` gets on a
 * period-anchored entity. `id` and `rowVersion` are ignored even when the client sends them:
 * creating is an insert, and `updateKualifikasiTendikAction` is the only path that may touch an
 * existing row.
 */
export async function createKualifikasiTendikAction(input: unknown): Promise<ActionResult<SaveEntryResult>> {
  return runAction(async () => {
    const actor = await requireActorCapability('entries.manage_all');
    const prodiId = await getCurrentProdiId();
    const data = kualifikasiTendikSchema.parse(input);

    const period = await assertPeriodOpen(db, prodiId);

    return saveEntry({
      user: actor,
      entityType: 'tendik_kualifikasi',
      intent: data.intent,
      values: {
        academicYearId: period.ts.id,
        jenisId: data.jenisId,
        nS3: data.nS3,
        nS2: data.nS2,
        nS1: data.nS1,
        nD4: data.nD4,
        nD3: data.nD3,
        nD2: data.nD2,
        nD1: data.nD1,
        nSma: data.nSma,
        unitKerja: data.unitKerja,
      },
      evidence: { bukti: data.buktiFileIds },
      warningNotes: data.warningNotes,
    });
  });
}
