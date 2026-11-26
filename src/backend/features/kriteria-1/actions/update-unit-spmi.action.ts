'use server';

import { unitSpmiSchema } from '@shared/schemas/kriteria-1/unit-spmi.schema';
import type { ActionResult } from '@shared/types/action-result.type';
import { requireActorCapability } from '../../../auth/require-actor-capability';
import { db } from '../../../db/client';
import { saveEntry } from '../../../lkps/workflow/save-entry';
import type { SaveEntryResult } from '../../../lkps/workflow/save-entry';
import { DomainError } from '../../../shared/domain-error';
import { getCurrentProdiId } from '../../../shared/get-current-prodi-id';
import { runAction } from '../../../shared/run-action';
import { assertPeriodOpen } from '../../period/lib/assert-period-open';

/**
 * An existing row of Tabel 1.B Unit SPMI dan SDM (PRD §8.10).
 *
 * `id` and `rowVersion` are both required: without them `saveEntry` would insert a second row
 * rather than update this one, and without the version an update cannot be made safe (PRD §7.2
 * rule 5).
 */
export async function updateUnitSpmiAction(input: unknown): Promise<ActionResult<SaveEntryResult>> {
  return runAction(async () => {
    const actor = await requireActorCapability('entries.manage_all');
    const prodiId = await getCurrentProdiId();
    const data = unitSpmiSchema.parse(input);
    if (!data.id || data.rowVersion === undefined) throw new DomainError('INVALID_INPUT', 'Entri yang diubah wajib menyertakan id dan versi.');

    const period = await assertPeriodOpen(db, prodiId);

    return saveEntry({
      user: actor,
      entityType: 'spmi_unit',
      intent: data.intent,
      id: data.id,
      rowVersion: data.rowVersion,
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
