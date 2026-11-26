'use server';

import { unitSpmiSchema } from '@shared/schemas/kriteria-1/unit-spmi.schema';
import type { ActionResult } from '@shared/types/action-result.type';
import { requireActorCapability } from '../../../auth/require-actor-capability';
import { db } from '../../../db/client';
import { saveEntry } from '../../../lkps/workflow/save-entry';
import type { SaveEntryResult } from '../../../lkps/workflow/save-entry';
import { getCurrentProdiId } from '../../../shared/get-current-prodi-id';
import { runAction } from '../../../shared/run-action';
import { assertPeriodOpen } from '../../period/lib/assert-period-open';

/**
 * A new row of Tabel 1.B Unit SPMI dan SDM (PRD §8.10) — type E, period-scoped, owner Prodi.
 *
 * `id` and `rowVersion` are ignored even when the client sends them: creating is an insert, and
 * `updateUnitSpmiAction` is the only path that may touch an existing row.
 *
 * Gated on `entries.manage_all`: `spmi_unit`'s `ownerMode` is `'prodi'`, so there is no personal
 * owner for `entries.manage_own` to match against — only Admin Prodi and Kaprodi may write here.
 */
export async function createUnitSpmiAction(input: unknown): Promise<ActionResult<SaveEntryResult>> {
  return runAction(async () => {
    const actor = await requireActorCapability('entries.manage_all');
    const prodiId = await getCurrentProdiId();
    const data = unitSpmiSchema.parse(input);

    const period = await assertPeriodOpen(db, prodiId);

    return saveEntry({
      user: actor,
      entityType: 'spmi_unit',
      intent: data.intent,
      values: {
        periodId: period.id,
        level: data.level,
        levelCustom: data.levelCustom,
        nama: data.nama,
        jumlahAuditor: data.jumlahAuditor,
        certified: data.certified,
        nonCertified: data.nonCertified,
        frekuensiPerTahun: data.frekuensiPerTahun,
      },
      evidence: {
        dokumen_spmi: data.dokumenSpmiFileIds,
        bukti_certified: data.buktiCertifiedFileIds,
        laporan_audit: data.laporanAuditFileIds,
      },
      warningNotes: data.warningNotes,
    });
  });
}
